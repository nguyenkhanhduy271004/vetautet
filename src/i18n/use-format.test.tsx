import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { I18nProvider, useI18n } from "./i18n-provider";
import { useFormat } from "./use-format";

const wrapper = (locale: "vi" | "en") =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <I18nProvider initialLocale={locale}>{children}</I18nProvider>;
  };

describe("useFormat", () => {
  it("formats with the provider's locale", () => {
    const vi = renderHook(() => useFormat(), { wrapper: wrapper("vi") });
    const en = renderHook(() => useFormat(), { wrapper: wrapper("en") });

    // Two providers with different locales side by side must not leak into each other.
    expect(vi.result.current.formatVnd(1500)).toBe("1.500 ₫");
    expect(en.result.current.formatVnd(1500)).toBe("1,500 ₫");
  });

  it("re-formats after the user switches language", () => {
    const { result } = renderHook(() => ({ i18n: useI18n(), fmt: useFormat() }), { wrapper: wrapper("vi") });
    expect(result.current.i18n.t("common.requestFailed")).not.toBe("common.requestFailed");

    act(() => result.current.i18n.setLocale("en"));

    expect(result.current.fmt.formatVnd(1500)).toBe("1,500 ₫");
    expect(document.cookie).toContain("vetautet.locale=en");
  });
});
