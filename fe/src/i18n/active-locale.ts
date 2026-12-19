import { DEFAULT_LOCALE, type Locale } from "./config";

// Browser-only mirror of the provider's locale for non-React code (api-client/SSE
// Accept-Language header). Do not read it during rendering - use useI18n()/useFormat().
let active: Locale = DEFAULT_LOCALE;

export function setActiveLocale(locale: Locale) {
  active = locale;
}

export function getActiveLocale(): Locale {
  return active;
}
