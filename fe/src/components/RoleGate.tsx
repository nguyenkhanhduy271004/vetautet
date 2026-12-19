"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";

const AUTH_PAGES = ["/login", "/register"];

function isAdminPath(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/**
 * Keeps the two areas apart: an ADMIN account only ever sees /admin, and everyone else
 * (customers and guests) never sees it. Login/register stay reachable for both.
 */
function redirectFor(pathname: string, isAuthenticated: boolean, role: string | null): string | null {
  if (AUTH_PAGES.includes(pathname)) return null;
  const isAdmin = isAuthenticated && role === "ADMIN";
  if (isAdmin && !isAdminPath(pathname)) return "/admin";
  if (!isAdmin && isAdminPath(pathname)) {
    return isAuthenticated ? "/" : `/login?returnTo=${encodeURIComponent(pathname)}`;
  }
  return null;
}

export function RoleGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, role, isLoading } = useAuth();

  const target = isLoading ? null : redirectFor(pathname, isAuthenticated, role);

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  // Admin pages must not flash for a non-admin while auth is still loading, and vice versa.
  if (target || (isLoading && isAdminPath(pathname))) return null;
  return <>{children}</>;
}
