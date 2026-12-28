import { Platform } from "react-native";
import Constants from "expo-constants";
import type { ApiErrorBody, AuthResponse } from "./types";
import { getLocale, t } from "./i18n";
import { getItem, removeItem, setItem } from "./storage";

const GATEWAY_PORT = 3002; // docker-compose maps the NestJS gateway to host port 3002

/**
 * EXPO_PUBLIC_API_URL wins. Otherwise reuse the host Metro is served from (the dev machine's LAN IP
 * on a phone, 10.0.2.2-equivalent on an emulator), so a device on the same Wi-Fi reaches the gateway.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (Platform.OS === "web") return `http://localhost:${GATEWAY_PORT}`;
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(":")[0];
  if (host) return `http://${host}:${GATEWAY_PORT}`;
  return Platform.OS === "android" ? `http://10.0.2.2:${GATEWAY_PORT}` : `http://localhost:${GATEWAY_PORT}`;
}

export const API_BASE_URL = resolveBaseUrl();

const ACCESS_KEY = "vetautet.accessToken";
const REFRESH_KEY = "vetautet.refreshToken";

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export class ApiError extends Error {
  statusCode: number;
  code?: string;
  constructor(body: ApiErrorBody) {
    super(Array.isArray(body.message) ? body.message.join(", ") : body.message || t("error.request"));
    this.name = "ApiError";
    this.statusCode = body.statusCode;
    this.code = body.code;
  }
}

export async function loadTokens(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
  [accessToken, refreshToken] = await Promise.all([getItem(ACCESS_KEY), getItem(REFRESH_KEY)]);
  return { accessToken, refreshToken };
}

export async function saveTokens(access: string, refresh: string): Promise<void> {
  accessToken = access;
  refreshToken = refresh;
  await Promise.all([setItem(ACCESS_KEY, access), setItem(REFRESH_KEY, refresh)]);
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  await Promise.all([removeItem(ACCESS_KEY), removeItem(REFRESH_KEY)]);
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

/** The auth context registers this so an unrecoverable 401 drops the session everywhere. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function parseError(res: Response): Promise<ApiErrorBody> {
  try {
    const data = await res.json();
    if (data && typeof data === "object" && "message" in data) {
      return {
        statusCode: data.statusCode ?? res.status,
        message: data.message ?? res.statusText,
        error: data.error ?? "Error",
        code: data.code,
      };
    }
  } catch {
    // fall through
  }
  return { statusCode: res.status, message: res.statusText || t("error.request"), error: "Error" };
}

function request(path: string, init: RequestInit, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { "Accept-Language": getLocale(), Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) } });
}

let refreshing: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (!refreshToken) throw new ApiError({ statusCode: 401, message: t("error.session"), error: "Unauthorized" });
  const res = await request("/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) }, null);
  if (!res.ok) throw new ApiError(await parseError(res));
  const data = (await res.json()) as AuthResponse;
  await saveTokens(data.accessToken, data.refreshToken);
  return data.accessToken;
}

export interface ApiOptions extends RequestInit {
  /** Don't attach the token or try a refresh (auth endpoints). */
  skipAuth?: boolean;
}

/**
 * Attaches the access token, refreshes once on 401 (shared across concurrent calls), throws ApiError.
 * Returns the raw response, for callers that read the body as it streams (chat).
 */
export async function apiFetchResponse(path: string, options: ApiOptions = {}): Promise<Response> {
  const { skipAuth, ...init } = options;
  let res: Response;
  try {
    res = await request(path, init, skipAuth ? null : accessToken);
  } catch {
    throw new ApiError({
      statusCode: 0,
      message: t("error.network", { url: API_BASE_URL }),
      error: "Network",
    });
  }

  if (res.status === 401 && !skipAuth && refreshToken) {
    try {
      refreshing = refreshing ?? refreshAccessToken();
      const token = await refreshing;
      res = await request(path, init, token);
    } catch (err) {
      await clearTokens();
      onUnauthorized?.();
      throw err instanceof ApiError
        ? err
        : new ApiError({ statusCode: 401, message: t("error.session"), error: "Unauthorized" });
    } finally {
      refreshing = null;
    }
  }

  if (res.status === 401 && !skipAuth) {
    await clearTokens();
    onUnauthorized?.();
  }
  if (!res.ok) throw new ApiError(await parseError(res));
  return res;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const res = await apiFetchResponse(path, options);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, o: ApiOptions = {}) => apiFetch<T>(path, { ...o, method: "GET" }),
  post: <T>(path: string, body?: unknown, o: ApiOptions = {}) =>
    apiFetch<T>(path, { ...o, method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown, o: ApiOptions = {}) =>
    apiFetch<T>(path, { ...o, method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: (path: string, o: ApiOptions = {}) => apiFetch<void>(path, { ...o, method: "DELETE" }),
};

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return t("error.unknown");
}

export function qs(params: Record<string, string | number | undefined | null>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}
