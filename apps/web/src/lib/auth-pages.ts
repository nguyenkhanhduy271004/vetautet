const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password"];

/** Pages for signed-out visitors: they show no navigation bar, footer or chat. */
export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.includes(pathname);
}
