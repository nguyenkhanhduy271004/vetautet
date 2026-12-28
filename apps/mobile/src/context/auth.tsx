import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, clearTokens, getRefreshToken, loadTokens, saveTokens, setUnauthorizedHandler } from "@/lib/api";
import type { AuthResponse, User } from "@/lib/types";

type Status = "loading" | "authenticated" | "guest";

interface AuthContextValue {
  status: Status;
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, email?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
}

/** May check tickets at the gate; the server decides, this only shows the way there. */
export const isStaff = (user: User | null) => user?.role === "STAFF" || user?.role === "ADMIN";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);

  const dropSession = useCallback(() => {
    setUser(null);
    setStatus("guest");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(dropSession);
    let cancelled = false;
    (async () => {
      const { accessToken, refreshToken } = await loadTokens();
      if (!accessToken && !refreshToken) {
        if (!cancelled) setStatus("guest");
        return;
      }
      try {
        const me = await api.get<User>("/users/me");
        if (!cancelled) {
          setUser(me);
          setStatus("authenticated");
        }
      } catch {
        // Network down: keep the tokens (they may still be valid) but treat as guest for now.
        if (!cancelled) setStatus("guest");
      }
    })();
    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [dropSession]);

  const applyAuth = useCallback(async (res: AuthResponse) => {
    await saveTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setStatus("authenticated");
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.post<AuthResponse>("/auth/login", { username, password }, { skipAuth: true });
      await applyAuth(res);
    },
    [applyAuth],
  );

  const register = useCallback(
    async (username: string, password: string, email?: string) => {
      const res = await api.post<AuthResponse>(
        "/auth/register",
        { username, password, email: email || undefined },
        { skipAuth: true },
      );
      await applyAuth(res);
    },
    [applyAuth],
  );

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const res = await api.post<AuthResponse>("/auth/change-password", { currentPassword, newPassword });
    await saveTokens(res.accessToken, res.refreshToken); // the earlier session has just ended
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      // Revoke server-side; a failure here must not keep the user signed in locally.
      await api.post("/auth/logout", { refreshToken }, { skipAuth: true }).catch(() => undefined);
    }
    await clearTokens();
    dropSession();
  }, [dropSession]);

  const refreshUser = useCallback(async () => {
    const me = await api.get<User>("/users/me");
    setUser(me);
  }, []);

  const value = useMemo(
    () => ({ status, user, login, register, changePassword, logout, refreshUser, setUser }),
    [status, user, login, register, changePassword, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
