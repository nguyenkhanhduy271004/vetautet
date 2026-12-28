// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { SESSION_HINT_COOKIE } from "@/lib/session-hint";
import { proxy } from "./proxy";

function visit(path: string, role?: string) {
  const request = new NextRequest(new URL(path, "http://localhost:3001"));
  if (role) request.cookies.set(SESSION_HINT_COOKIE, role);
  const response = proxy(request);
  const location = response.headers.get("location");
  return location ? new URL(location) : null;
}

describe("proxy", () => {
  it("lets anyone through to public pages", () => {
    expect(visit("/")).toBeNull();
    expect(visit("/trips?origin=HAN&destination=SGN&date=2027-02-01")).toBeNull();
    expect(visit("/tickets")).toBeNull();
    expect(visit("/tickets/1")).toBeNull(); // old links, redirected to /tickets by the page
    expect(visit("/login")).toBeNull();
  });

  it("sends signed-out visitors of private pages to login, remembering where they were going", () => {
    const target = visit("/trips/12?origin=HAN&date=2027-02-01");
    expect(target?.pathname).toBe("/login");
    expect(target?.searchParams.get("returnTo")).toBe("/trips/12?origin=HAN&date=2027-02-01");

    expect(visit("/orders")?.pathname).toBe("/login");
    expect(visit("/checkout/ORD1")?.pathname).toBe("/login");
    expect(visit("/admin/saga")?.pathname).toBe("/login");
  });

  it("keeps non-admins out of /admin", () => {
    expect(visit("/admin", "USER")?.pathname).toBe("/");
    expect(visit("/admin/notifications", "USER")?.pathname).toBe("/");
    expect(visit("/administrator", "USER")).toBeNull(); // only the /admin segment, not any prefix
  });

  it("lets signed-in users and admins through", () => {
    expect(visit("/orders", "USER")).toBeNull();
    expect(visit("/admin/i18n", "ADMIN")).toBeNull();
  });
});
