"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, getErrorMessage } from "@/lib/api-client";

/**
 * GETs `path` and again whenever it changes; null means "not yet". The previous data stays readable while the next
 * answer loads, and answers that arrive out of order are dropped.
 */
export function useApi<T>(path: string | null) {
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  const key = path && `${version}:${path}`;

  useEffect(() => {
    if (!path || !key) return;
    let cancelled = false;
    apiGet<T>(path)
      .then((data) => {
        if (!cancelled) setResult({ key, data, error: null });
      })
      .catch((err) => {
        if (!cancelled) setResult((prev) => ({ key, data: prev?.data ?? null, error: getErrorMessage(err) }));
      });
    return () => {
      cancelled = true;
    };
  }, [path, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return {
    data: result?.data ?? null,
    error: result?.key === key ? result?.error ?? null : null,
    loading: key !== null && result?.key !== key,
    reload,
  };
}
