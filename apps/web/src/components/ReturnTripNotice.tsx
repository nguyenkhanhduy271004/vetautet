"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/i18n-provider";

/** While choosing the way back: the way out is held but not paid yet. */
export function ReturnTripNotice({ pair }: { pair: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-foreground">{t("trips.roundTrip.chooseReturn")}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("trips.roundTrip.chooseReturnHint", { order: pair })}</p>
      </div>
      <Link href={`/checkout/${pair}`} className="shrink-0 text-sm font-semibold text-primary hover:underline">
        {t("trips.roundTrip.skip")}
      </Link>
    </div>
  );
}
