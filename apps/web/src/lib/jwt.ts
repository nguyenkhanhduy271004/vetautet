import type { UserRole } from "@/types/api";

export interface JwtPayload {
  sub: string | number;
  username: string;
  role: UserRole;
  iat?: number;
  exp?: number;
  [key: string]: unknown;
}

/**
 * Decodes the payload segment of a JWT. This is a client-side convenience
 * for UI purposes only (e.g. showing/hiding the admin nav link) and is NOT
 * a security boundary - the server always re-checks authorization.
 */
export function decodeJwt(token: string): JwtPayload | null {
  try {
    const segments = token.split(".");
    if (segments.length < 2) return null;
    const base64 = segments[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary =
      typeof window !== "undefined"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("binary");
    const json = decodeURIComponent(
      Array.prototype.map
        .call(binary, (c: string) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}
