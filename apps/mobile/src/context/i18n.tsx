import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LOCALES, setActiveLocale, t as translate, type Locale, type MessageKey, type MessageParams } from "@/lib/i18n";

const LOCALE_KEY = "vetautet.locale";

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: MessageParams) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/** Holds the app language (Vietnamese until the user picks another) and remembers it on the device. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setState] = useState<Locale | null>(null);

  const apply = useCallback((next: Locale) => {
    setActiveLocale(next);
    setState(next);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(LOCALE_KEY)
      .catch(() => null)
      .then((saved) => apply(LOCALES.find((l) => l === saved) ?? "vi"));
  }, [apply]);

  const value = useMemo<I18nContextValue | null>(
    () =>
      locale && {
        locale,
        setLocale: (next) => {
          apply(next);
          void AsyncStorage.setItem(LOCALE_KEY, next).catch(() => undefined);
        },
        // A new function per language, so memoized callbacks that depend on `t` update too.
        t: (key, params) => translate(key, params),
      },
    [locale, apply],
  );

  // Wait for the saved language rather than flash Vietnamese first.
  return value ? <I18nContext.Provider value={value}>{children}</I18nContext.Provider> : null;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
