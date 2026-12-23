"use client";

import { Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/i18n-provider";

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      {label ?? t("common.loading")}
    </div>
  );
}
