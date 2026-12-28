"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthResponse, User, UserRole } from "@/types/api";
import {
  apiGet,
  apiPost,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
  syncSessionHint,
} from "@/lib/api-client";
import { decodeJwt } from "@/lib/jwt";

interface AuthContextValue {
  user: User | null;
  accessToken: string | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<UserRole | null>;
  register: (username: string, password: string, email?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadUser = useCallback(async () => {
    try {
      const me = await apiGet<User>("/users/me");
      setUser(me);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const token = getAccessToken();
    // Sessions created before the proxy existed have tokens but no cookie hint yet.
    syncSessionHint();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate auth state from localStorage on mount
    setAccessToken(token);
    if (token) {
      loadUser().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyAuthResponse = useCallback((data: AuthResponse) => {
    setTokens(data.accessToken, data.refreshToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await apiPost<AuthResponse>(
        "/auth/login",
        { username, password },
        { skipAuth: true },
      );
      applyAuthResponse(data);
      return decodeJwt(data.accessToken)?.role ?? null;
    },
    [applyAuthResponse],
  );

  const register = useCallback(
    async (username: string, password: string, email?: string) => {
      const data = await apiPost<AuthResponse>(
        "/auth/register",
        { username, password, email: email || undefined },
        { skipAuth: true },
      );
      applyAuthResponse(data);
    },
    [applyAuthResponse],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      applyAuthResponse(await apiPost<AuthResponse>("/auth/change-password", { currentPassword, newPassword }));
      await loadUser(); // the session answer leaves out the avatar and dates
    },
    [applyAuthResponse, loadUser],
  );

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await apiPost("/auth/logout", { refreshToken }, { skipAuth: true });
      }
    } catch {
      // ignore - we clear local state regardless
    }
    clearTokens();
    setAccessToken(null);
    setUser(null);
  }, []);

  const role = useMemo<UserRole | null>(() => {
    if (!accessToken) return null;
    return decodeJwt(accessToken)?.role ?? null;
  }, [accessToken]);

  const value: AuthContextValue = {
    user,
    accessToken,
    role,
    isAuthenticated: !!accessToken,
    isLoading,
    login,
    register,
    changePassword,
    logout,
    refreshUser: loadUser,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
