/**
 * Cookie mirror of "who is signed in" for src/proxy.ts, which runs on the server and cannot read
 * localStorage (where the tokens live). Holds only the role from the access token.
 *
 * It is a HINT for early redirects (optimistic check), NOT a security boundary: anyone can forge
 * it. Every API call is still authorized by the gateway from the JWT itself.
 */
export const SESSION_HINT_COOKIE = "vetautet.session";

/** Matches the gateway's refresh-token lifetime (JWT_REFRESH_EXPIRES_DAYS). */
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function writeSessionHint(role: string | null | undefined) {
  if (typeof document === "undefined") return;
  if (!role) {
    document.cookie = `${SESSION_HINT_COOKIE}=; path=/; max-age=0; samesite=lax`;
    return;
  }
  document.cookie = `${SESSION_HINT_COOKIE}=${encodeURIComponent(role)}; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax`;
}
