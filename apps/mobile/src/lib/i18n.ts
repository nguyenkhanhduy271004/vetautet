import { MESSAGES } from "./messages";

export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type MessageKey = keyof typeof MESSAGES;
export type MessageParams = Record<string, string | number>;

let active: Locale = "vi";

export function getLocale(): Locale {
  return active;
}

/** Called by the I18nProvider only; screens change the language with useI18n().setLocale. */
export function setActiveLocale(locale: Locale) {
  active = locale;
}

/**
 * Text in the current language. For helpers outside React; a component must take `t` from useI18n()
 * instead, so that it re-renders when the language changes.
 */
export function t(key: MessageKey, params: MessageParams = {}): string {
  return MESSAGES[key][active].replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}
