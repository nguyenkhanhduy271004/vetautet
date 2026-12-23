import type { ApiErrorBody, AuthResponse } from "@/types/api";
import { getActiveLocale } from "@/i18n/active-locale";
import { MESSAGES } from "@/i18n/messages";
import { translate, type MessageKey } from "@/i18n/translate";
import { decodeJwt } from "@/lib/jwt";
import { writeSessionHint } from "@/lib/session-hint";

/** Translates a fallback message outside React using the active locale. */
function tr(key: MessageKey): string {
  return translate(MESSAGES[getActiveLocale()], key);
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

const ACCESS_TOKEN_KEY = "vetautet.accessToken";
const REFRESH_TOKEN_KEY = "vetautet.refreshToken";

export class ApiError extends Error {
  statusCode: number;
  error: string;
  rawMessage: string | string[];

  constructor(body: ApiErrorBody) {
    const msg = Array.isArray(body.message) ? body.message.join(", ") : body.message;
    super(msg || tr("common.requestFailed"));
    this.name = "ApiError";
    this.statusCode = body.statusCode;
    this.error = body.error;
    this.rawMessage = body.message;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken: string, refreshToken: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  syncSessionHint();
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  writeSessionHint(null);
}

/** Re-derives the proxy's session cookie from the stored tokens (also run once on app start). */
export function syncSessionHint() {
  const accessToken = getAccessToken();
  writeSessionHint(accessToken && getRefreshToken() ? (decodeJwt(accessToken)?.role ?? null) : null);
}

/** Prefixes a relative path (e.g. avatarPath) returned by the API with the base URL. */
export function resolveApiUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

async function parseErrorBody(res: Response): Promise<ApiErrorBody> {
  try {
    const data = await res.json();
    if (data && typeof data === "object" && "message" in data) {
      return {
        statusCode: data.statusCode ?? res.status,
        message: data.message ?? res.statusText,
        error: data.error ?? "Error",
      };
    }
    return { statusCode: res.status, message: res.statusText || tr("common.requestFailed"), error: "Error" };
  } catch {
    return { statusCode: res.status, message: res.statusText || tr("common.requestFailed"), error: "Error" };
  }
}

function buildHeaders(options: RequestInit, token: string | null): Headers {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  // The gateway translates error messages (and notification texts) into this language.
  if (!headers.has("Accept-Language")) headers.set("Accept-Language", getActiveLocale());
  return headers;
}

async function rawFetch(path: string, options: RequestInit, token: string | null): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: buildHeaders(options, token),
  });
}

let refreshPromise: Promise<AuthResponse> | null = null;

async function performRefresh(): Promise<AuthResponse> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new ApiError({ statusCode: 401, message: tr("common.notAuthenticated"), error: "Unauthorized" });
  }
  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept-Language": getActiveLocale() },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    const body = await parseErrorBody(res);
    throw new ApiError(body);
  }
  const data = (await res.json()) as AuthResponse;
  setTokens(data.accessToken, data.refreshToken);
  return data;
}

/** Refreshes the access token once (shared with concurrent apiFetch refreshes). Used by the SSE client. */
export async function refreshAccessToken(): Promise<string> {
  try {
    refreshPromise = refreshPromise ?? performRefresh();
    return (await refreshPromise).accessToken;
  } finally {
    refreshPromise = null;
  }
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  clearTokens();
  const current = window.location.pathname + window.location.search;
  if (window.location.pathname !== "/login") {
    // This runs outside React (plain fetch wrapper), so router.push() isn't available here;
    // a full navigation is intentional to reset all in-memory app state on auth failure.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login?returnTo=${encodeURIComponent(current)}`;
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Skip attaching the Authorization header and the 401 refresh/retry dance (used for auth endpoints). */
  skipAuth?: boolean;
}

/**
 * Fetch wrapper that attaches the stored access token, retries exactly once
 * after a silent refresh on a 401, and throws ApiError with the parsed
 * {statusCode, message, error} body on any non-2xx response.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const res = await apiFetchResponse(path, options);

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

/** Like apiFetch, but hands back the successful Response unread (for streamed bodies). */
export async function apiFetchResponse(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const { skipAuth, ...rest } = options;
  const token = skipAuth ? null : getAccessToken();

  let res = await rawFetch(path, rest, token);

  if (res.status === 401 && !skipAuth) {
    try {
      refreshPromise = refreshPromise ?? performRefresh();
      const refreshed = await refreshPromise;
      res = await rawFetch(path, rest, refreshed.accessToken);
    } catch (err) {
      redirectToLogin();
      throw err instanceof ApiError
        ? err
        : new ApiError({ statusCode: 401, message: tr("common.sessionExpired"), error: "Unauthorized" });
    } finally {
      refreshPromise = null;
    }

    if (res.status === 401) {
      redirectToLogin();
    }
  }

  if (!res.ok) {
    const body = await parseErrorBody(res);
    throw new ApiError(body);
  }
  return res;
}

export function apiGet<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: "GET" });
}

export function apiPost<T>(path: string, body?: unknown, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, {
    ...options,
    method: "POST",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPatch<T>(path: string, body?: unknown, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, {
    ...options,
    method: "PATCH",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function apiPut<T>(path: string, body: unknown, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: "PUT", body: JSON.stringify(body) });
}

export function apiDelete(path: string, options: ApiFetchOptions = {}): Promise<void> {
  return apiFetch<void>(path, { ...options, method: "DELETE" });
}

export function apiPatchNoBody(path: string, options: ApiFetchOptions = {}): Promise<void> {
  return apiFetch<void>(path, { ...options, method: "PATCH" });
}

export function apiPostForm<T>(path: string, form: FormData, options: ApiFetchOptions = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: "POST", body: form });
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return tr("common.somethingWentWrong");
}
