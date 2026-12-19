"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";

/**
 * Sends signed-out users to /login (coming back to `returnTo` afterwards).
 * @returns true while the session is unknown or being left - render a spinner instead of the page.
 */
export function useRequireAuth(returnTo: string): boolean {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [isLoading, isAuthenticated, returnTo, router]);

  return isLoading || !isAuthenticated;
}
