"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";

/** Payment methods the server has switched off. Empty while loading or on an error: paying then explains itself. */
export function useDisabledPaymentMethods(): string[] {
  const [disabled, setDisabled] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiGet<{ disabled: string[] }>("/payments/methods")
      .then((r) => {
        if (!cancelled) setDisabled(r.disabled ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return disabled;
}
