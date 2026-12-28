"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { apiGet } from "@/lib/api-client";
import { isoDay } from "@/lib/date-range";
import type { PriceCalendarResponse } from "@/types/api";

const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDay(new Date(y, m - 1, d + n));
};
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return isoDay(new Date(y, m - 1 + n, 1)).slice(0, 7);
};

/**
 * Departure date with a month calendar and the lowest fare per day. Replaces <input type="date">, which shows
 * mm/dd or dd/mm depending on the browser's language, so 5 February and 2 May were easily mixed up.
 */
export function DateField({
  id,
  value,
  min,
  origin,
  destination,
  onChange,
  placeholder,
  className,
}: {
  id: string;
  value: string;
  min: string;
  origin: string;
  destination: string;
  onChange: (iso: string) => void;
  /** Shown while there is no date. */
  placeholder?: string;
  className?: string;
}) {
  const { t, intlLocale } = useI18n();
  const { formatDay, formatVnd } = useFormat();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(value || min);
  const [prices, setPrices] = useState<{ key: string; days: Record<string, number> } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const month = focused.slice(0, 7);
  const key = `${origin}:${destination}:${month}`;

  useEffect(() => {
    if (!open || !origin || !destination || origin === destination) return;
    let cancelled = false;
    apiGet<PriceCalendarResponse>(
      `/trips/search/price-calendar?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&month=${month}`,
    )
      .then((r) => {
        if (!cancelled) setPrices({ key, days: Object.fromEntries((r.entries ?? []).map((e) => [e.date.slice(0, 10), e.lowestPrice])) });
      })
      .catch(() => undefined); // the calendar works without fares
    return () => {
      cancelled = true;
    };
  }, [open, origin, destination, month, key]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const cells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
    const days = new Date(y, m, 0).getDate();
    return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  }, [month]);
  const weekdays = useMemo(
    // 5 January 2026 is a Monday.
    () => Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 5 + i).toLocaleDateString(intlLocale, { weekday: "narrow" })),
    [intlLocale],
  );
  const [year, monthNumber] = month.split("-").map(Number);
  const title = new Date(year, monthNumber - 1, 1).toLocaleDateString(intlLocale, { month: "long", year: "numeric" });
  const fares = prices?.key === key ? prices.days : {};

  const moveTo = (iso: string) => setFocused(iso < min ? min : iso);
  const focusDay = (iso: string) => {
    moveTo(iso);
    // After React has drawn the (possibly new) month.
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[data-focused="true"]')?.focus());
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (KEY_STEPS[e.key] && (e.target as HTMLElement).dataset.day) {
      e.preventDefault();
      focusDay(addDays(focused, KEY_STEPS[e.key]));
    }
  };

  return (
    <div ref={root} className="relative" onKeyDown={open ? onKeyDown : undefined}>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) return setOpen(false);
          setOpen(true);
          focusDay(value || min);
        }}
        className={cn(
          "h-10 w-full cursor-pointer rounded-lg border border-border-strong bg-surface px-3 text-left text-sm tabular-nums text-foreground transition-colors hover:bg-surface-hover focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25",
          className,
        )}
      >
        {value ? formatDay(value) : <span className="text-muted-foreground">{placeholder}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("trips.search.date")}
          className="absolute right-0 top-full z-30 mt-2 w-full min-w-[19rem] rounded-xl border border-border bg-surface p-3 shadow-[var(--shadow-search)] sm:w-[22rem]"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label={t("trips.search.prevMonth")}
              disabled={month <= min.slice(0, 7)}
              onClick={() => moveTo(`${addMonths(month, -1)}-01`)}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span aria-live="polite" className="text-sm font-semibold text-foreground first-letter:uppercase">
              {title}
            </span>
            <button
              type="button"
              aria-label={t("trips.search.nextMonth")}
              onClick={() => moveTo(`${addMonths(month, 1)}-01`)}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-hover"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs text-muted-foreground" aria-hidden>
            {weekdays.map((w, i) => (
              <span key={i} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((iso, i) => {
              if (!iso) return <span key={i} />;
              const fare = fares[iso];
              const selected = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  data-day={iso}
                  data-focused={iso === focused}
                  tabIndex={iso === focused ? 0 : -1}
                  disabled={iso < min}
                  aria-pressed={selected}
                  aria-label={fare ? `${formatDay(iso)}, ${t("trips.results.fromPrice", { price: formatVnd(fare) })}` : formatDay(iso)}
                  onClick={() => {
                    onChange(iso);
                    close();
                  }}
                  className={cn(
                    "flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-30",
                    selected ? "bg-primary text-white" : "text-foreground hover:bg-surface-hover",
                  )}
                >
                  {Number(iso.slice(8))}
                  {fare > 0 && (
                    <span className={cn("text-[0.6875rem] leading-none", selected ? "text-white" : "text-success")}>{Math.round(fare / 1000)}k</span>
                  )}
                </button>
              );
            })}
          </div>
          {Object.values(fares).some((f) => f > 0) && <p className="mt-2 text-center text-xs text-muted-foreground">{t("trips.search.fareHint")}</p>}
        </div>
      )}
    </div>
  );
}
