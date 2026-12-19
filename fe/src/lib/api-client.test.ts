import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setActiveLocale } from "@/i18n/active-locale";
import { ApiError, apiGet, getAccessToken, getRefreshToken, setTokens } from "./api-client";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("apiFetch", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    setTokens("old-access", "old-refresh");
    setActiveLocale("en");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the bearer token and the active language", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));

    await expect(apiGet("/users/me")).resolves.toEqual({ ok: true });

    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer old-access");
    expect(headers.get("Accept-Language")).toBe("en");
  });

  it("refreshes ONCE for concurrent 401s and retries every request with the new token", async () => {
    // The gateway rotates refresh tokens and rejects a reused one, so two parallel
    // refreshes with the same token would log the user out.
    let resolveRefresh!: (r: Response) => void;
    fetchMock.mockImplementation((url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh")) {
        return new Promise<Response>((resolve) => (resolveRefresh = resolve));
      }
      const auth = new Headers(init.headers).get("Authorization");
      return Promise.resolve(auth === "Bearer new-access" ? json(200, { url }) : json(401, { message: "expired" }));
    });

    const a = apiGet("/a");
    const b = apiGet("/b");
    await vi.waitFor(() => expect(resolveRefresh).toBeTypeOf("function"));
    await new Promise((r) => setTimeout(r, 0));
    resolveRefresh(json(200, { accessToken: "new-access", refreshToken: "new-refresh", user: {} }));

    await expect(Promise.all([a, b])).resolves.toEqual([
      { url: expect.stringContaining("/a") },
      { url: expect.stringContaining("/b") },
    ]);
    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/auth/refresh"));
    expect(refreshCalls).toHaveLength(1);
    expect(getAccessToken()).toBe("new-access");
    expect(getRefreshToken()).toBe("new-refresh");
  });

  it("clears the session and throws when the refresh is rejected", async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith("/auth/refresh")
          ? json(401, { statusCode: 401, message: "Refresh token is invalid", error: "Unauthorized" })
          : json(401, { message: "expired" }),
      ),
    );

    const error = await apiGet("/users/me").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).statusCode).toBe(401);
    expect(getAccessToken()).toBeNull();
  });

  it("surfaces the gateway's translated error message", async () => {
    fetchMock.mockResolvedValueOnce(
      json(404, { statusCode: 404, message: "Không tìm thấy đơn hàng", error: "Not Found" }),
    );

    await expect(apiGet("/orders/X")).rejects.toMatchObject({
      statusCode: 404,
      message: "Không tìm thấy đơn hàng",
    });
  });
});
