"use client";

import { Languages } from "lucide-react";
import { useI18n } from "@/i18n/i18n-provider";
import { LOCALES } from "@/i18n/config";

/** Compact VI/EN toggle; the choice is stored in a cookie so the server renders it next time. */
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  const next = LOCALES[(LOCALES.indexOf(locale) + 1) % LOCALES.length];
  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      title={`${t("common.language")}: ${t(`common.languages.${next}`)}`}
      aria-label={`${t("common.language")}: ${t(`common.languages.${locale}`)}`}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold uppercase text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
    >
      <Languages className="h-4 w-4" strokeWidth={1.5} />
      {locale}
    </button>
  );
}
