"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Moon, Search, SlidersHorizontal, Sun, Sunrise, Sunset, TrainFront, X } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type {
  PriceCalendarEntry,
  PriceCalendarResponse,
  Station,
  StationsResponse,
  TripSearchResponse,
  TripSearchResult,
} from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { BookingStepper } from "@/components/BookingStepper";
import { NearestDays } from "@/components/NearestDays";
import { TripSearchForm } from "@/components/TripSearchForm";
import { ReturnTripNotice } from "@/components/ReturnTripNotice";
import { TripResultCard } from "@/components/TripResultCard";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FieldError, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { cn } from "@/components/ui/cn";
import { seatClassLabel } from "@/components/SeatMap";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const TIME_OF_DAY_OPTIONS = [
  { value: "MORNING", labelKey: "trips.timeOfDay.MORNING", hint: "06:00 - 12:00", icon: Sunrise },
  { value: "AFTERNOON", labelKey: "trips.timeOfDay.AFTERNOON", hint: "12:00 - 18:00", icon: Sun },
  { value: "EVENING", labelKey: "trips.timeOfDay.EVENING", hint: "18:00 - 24:00", icon: Sunset },
  { value: "NIGHT", labelKey: "trips.timeOfDay.NIGHT", hint: "00:00 - 06:00", icon: Moon },
] as const satisfies readonly { labelKey: MessageKey; [k: string]: unknown }[];

const SORT_OPTIONS = [
  { value: "", labelKey: "trips.sort.DEFAULT" },
  { value: "PRICE_ASC", labelKey: "trips.sort.PRICE_ASC" },
  { value: "PRICE_DESC", labelKey: "trips.sort.PRICE_DESC" },
  { value: "DEPARTURE_ASC", labelKey: "trips.sort.DEPARTURE_ASC" },
  { value: "DURATION_ASC", labelKey: "trips.sort.DURATION_ASC" },
] as const satisfies readonly { labelKey: MessageKey; [k: string]: unknown }[];

const PRICE_PRESETS = [
  { labelKey: "trips.pricePresets.under500k", min: "", max: "500000" },
  { labelKey: "trips.pricePresets.from500kTo1m", min: "500000", max: "1000000" },
  { labelKey: "trips.pricePresets.over1m", min: "1000000", max: "" },
] as const satisfies readonly { labelKey: MessageKey; [k: string]: unknown }[];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function formatWeekdayShort(iso: string, intlLocale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(intlLocale, { weekday: "short" });
}

export default function TripsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <SkeletonCard />
        </div>
      }
    >
      <TripsPageInner />
    </Suspense>
  );
}

function TripsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, intlLocale } = useI18n();
  const { formatDay, formatDayMonth, formatVnd } = useFormat();

  const origin = searchParams.get("origin") ?? "";
  const destination = searchParams.get("destination") ?? "";
  const date = searchParams.get("date") ?? "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || 10);
  const seatClass = searchParams.get("seatClass") ?? "";
  const minPrice = searchParams.get("minPrice") ?? "";
  const maxPrice = searchParams.get("maxPrice") ?? "";
  const timeOfDay = searchParams.get("timeOfDay") ?? "";
  const sort = searchParams.get("sort") ?? "";
  const returnDate = searchParams.get("returnDate") ?? "";
  /** The unpaid order of the way out: this search is for the way back. */
  const pair = searchParams.get("pair") ?? "";

  const hasQuery = !!(origin && destination && date);

  // --- Editable search bar (origin / destination / date) ---
  const [stations, setStations] = useState<Station[] | null>(null);
  const [originDraft, setOriginDraft] = useState(origin);
  const [destinationDraft, setDestinationDraft] = useState(destination);
  const [dateDraft, setDateDraft] = useState(date || todayIso());
  const [returnDraft, setReturnDraft] = useState(returnDate);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync edit-bar drafts when the URL query changes
    setOriginDraft(origin);
    setDestinationDraft(destination);
    setDateDraft(date || todayIso());
    setReturnDraft(returnDate);
  }, [origin, destination, date, returnDate]);

  useEffect(() => {
    let cancelled = false;
    apiGet<StationsResponse>("/stations")
      .then((data) => {
        if (!cancelled) setStations(data.stations ?? []);
      })
      .catch(() => {
        /* non-fatal: the edit bar just falls back to disabled selects */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // --- Filters (mobile collapsible) ---
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minPriceDraft, setMinPriceDraft] = useState(minPrice);
  const [maxPriceDraft, setMaxPriceDraft] = useState(maxPrice);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync price drafts when the URL query changes
    setMinPriceDraft(minPrice);
    setMaxPriceDraft(maxPrice);
  }, [minPrice, maxPrice]);

  // --- Trip results ---
  const [trips, setTrips] = useState<TripSearchResult[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seatClassOptions, setSeatClassOptions] = useState<string[]>([]);

  useEffect(() => {
    if (!hasQuery) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset results while a new search is in flight
    setTrips(null);
    setLoadError(null);
    const qs = new URLSearchParams();
    qs.set("origin", origin);
    qs.set("destination", destination);
    qs.set("date", date);
    qs.set("page", String(page));
    qs.set("limit", String(limit));
    if (seatClass) qs.set("seatClass", seatClass);
    if (minPrice) qs.set("minPrice", minPrice);
    if (maxPrice) qs.set("maxPrice", maxPrice);
    if (timeOfDay) qs.set("timeOfDay", timeOfDay);
    if (sort) qs.set("sort", sort);

    apiGet<TripSearchResponse>(`/trips/search?${qs.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setTrips(data.trips ?? []);
        setTotal(data.total ?? 0);
        setSeatClassOptions((prev) => {
          const set = new Set(prev);
          for (const t of data.trips ?? []) {
            for (const sc of t.seatClasses ?? []) set.add(sc.seatClass);
          }
          return Array.from(set).sort();
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(getErrorMessage(err));
        setTrips([]);
        setTotal(0);
      });
    return () => {
      cancelled = true;
    };
  }, [hasQuery, origin, destination, date, page, limit, seatClass, minPrice, maxPrice, timeOfDay, sort]);

  // --- Price calendar strip ---
  const [calendar, setCalendar] = useState<PriceCalendarEntry[] | null>(null);
  useEffect(() => {
    if (!hasQuery) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the calendar when the query becomes invalid
      setCalendar(null);
      return;
    }
    let cancelled = false;
    const month = date.slice(0, 7);
    apiGet<PriceCalendarResponse>(
      `/trips/search/price-calendar?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&month=${encodeURIComponent(month)}`,
    )
      .then((data) => {
        if (!cancelled) setCalendar(data.entries ?? []);
      })
      .catch(() => {
        if (!cancelled) setCalendar(null);
      });
    return () => {
      cancelled = true;
    };
  }, [hasQuery, origin, destination, date]);

  const cheapestCalendarPrice = useMemo(() => {
    if (!calendar) return null;
    const positives = calendar.map((c) => c.lowestPrice).filter((p) => p > 0);
    return positives.length > 0 ? Math.min(...positives) : null;
  }, [calendar]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const tripCarry: Record<string, string> = pair ? { pair } : returnDate ? { returnDate } : {};

  function pushParams(next: URLSearchParams) {
    router.push(`/trips?${next.toString()}`);
  }

  function applyFilter(updates: Record<string, string>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.set("page", "1");
    pushParams(next);
  }

  function goToPage(p: number) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("page", String(p));
    pushParams(next);
  }

  function setSearchDate(d: string) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("date", d);
    next.set("page", "1");
    pushParams(next);
  }

  function clearFilters() {
    const next = new URLSearchParams(tripCarry);
    next.set("origin", origin);
    next.set("destination", destination);
    next.set("date", date);
    next.set("page", "1");
    pushParams(next);
  }

  const handleEditSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!originDraft || !destinationDraft || originDraft === destinationDraft || !dateDraft) return;
    const next = new URLSearchParams();
    if (pair) next.set("pair", pair);
    else if (returnDraft) next.set("returnDate", returnDraft);
    next.set("origin", originDraft);
    next.set("destination", destinationDraft);
    next.set("date", dateDraft);
    next.set("page", "1");
    pushParams(next);
  };

  const swapDraft = () => {
    setOriginDraft(destinationDraft);
    setDestinationDraft(originDraft);
  };

  const hasActiveFilters = !!(seatClass || minPrice || maxPrice || timeOfDay);
  const activeFilterCount = [seatClass, minPrice || maxPrice, timeOfDay].filter(Boolean).length;

  const originLabel = trips?.[0]?.originName ?? origin;
  const destinationLabel = trips?.[0]?.destinationName ?? destination;

  if (!hasQuery) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <EmptyState
          icon={Search}
          title={t("trips.missingQuery.title")}
          description={t("trips.missingQuery.description")}
          action={
            <Link
              href="/"
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover"
            >
              {t("trips.missingQuery.back")}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Top Navy Search Header Strip */}
      <section className="border-b border-border bg-surface py-4">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div>
            <TripSearchForm
              stations={stations}
              origin={originDraft}
              destination={destinationDraft}
              date={dateDraft}
              returnDate={returnDraft}
              onReturnDateChange={pair ? undefined : setReturnDraft}
              onOriginChange={setOriginDraft}
              onDestinationChange={setDestinationDraft}
              onDateChange={setDateDraft}
              onSwap={swapDraft}
              onSubmit={handleEditSearch}
              submitLabel={t("trips.search.searchAgain")}
              variant="compact"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
        <BookingStepper currentStep={1} />
        {pair && <ReturnTripNotice pair={pair} />}

        {/* Price Calendar Strip */}
        {calendar && calendar.length > 0 && (
          <div className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold text-primary">{t("trips.calendar.title")}
              </h2>
              <span className="text-xs text-muted-foreground">
                {t("trips.calendar.hint")}
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {calendar.map((entry) => {
                const isSelected = entry.date === date;
                const noTrips = entry.lowestPrice <= 0;
                const isCheapest =
                  !noTrips &&
                  cheapestCalendarPrice !== null &&
                  entry.lowestPrice === cheapestCalendarPrice;
                return (
                  <button
                    key={entry.date}
                    type="button"
                    disabled={noTrips}
                    onClick={() => setSearchDate(entry.date)}
                    className={cn(
                      "flex min-w-[92px] shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-lg border px-3 py-2 text-xs transition-colors",
                      isSelected
                        ? "border-foreground bg-foreground text-background"
                        : isCheapest
                          ? "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-hover"
                          : "border-border bg-surface-muted text-foreground hover:border-border-strong hover:bg-surface-hover",
                      noTrips && "cursor-not-allowed opacity-40",
                    )}
                  >
                    <span
                      className={cn(
                        "text-xs",
                        isSelected ? "text-background/70" : "text-muted-foreground",
                      )}
                    >
                      {formatWeekdayShort(entry.date, intlLocale)} · {formatDayMonth(entry.date)}
                    </span>
                    <span
                      className={cn(
                        "text-sm font-medium tabular-nums",
                        isSelected
                          ? "text-background"
                          : isCheapest
                            ? "text-success"
                            : noTrips
                              ? "text-muted-foreground"
                              : "text-foreground",
                      )}
                    >
                      {noTrips ? t("trips.calendar.noTrips") : formatVnd(entry.lowestPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
          {/* Left Filter Sidebar */}
          <aside className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-foreground shadow-[var(--shadow-card)] lg:hidden"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                {t("trips.filters.toggle")}
                {activeFilterCount > 0 && (
                  <span className="rounded-md bg-surface-hover px-2 py-0.5 text-xs font-medium text-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              <span className="text-xs font-semibold text-primary">
                {filtersOpen ? t("trips.filters.collapse") : t("trips.filters.expand")}
              </span>
            </button>

            <div className={cn("flex-col gap-4", filtersOpen ? "flex" : "hidden", "lg:flex")}>
              <Card className="lg:sticky lg:top-24">
                <CardContent className="flex flex-col gap-5 p-5">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">{t("trips.filters.title")}
                    </h3>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-danger hover:underline"
                      >
                        <X className="h-3 w-3" />
                        {t("trips.filters.clear")}
                      </button>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="seatClass">{t("trips.filters.seatClass")}</Label>
                    <Select
                      id="seatClass"
                      value={seatClass}
                      onChange={(e) => applyFilter({ seatClass: e.target.value })}
                    >
                      <option value="">{t("trips.filters.allSeatClasses")}</option>
                      {seatClassOptions.map((sc) => (
                        <option key={sc} value={sc}>
                          {seatClassLabel(t, sc)}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label>{t("trips.filters.departureTime")}</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {TIME_OF_DAY_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = timeOfDay === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              applyFilter({ timeOfDay: active ? "" : opt.value })
                            }
                            className={cn(
                              "flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-xs transition-colors",
                              active
                                ? "border-foreground/50 bg-surface-hover text-foreground"
                                : "border-border bg-surface-muted text-muted-foreground hover:border-border-strong hover:text-foreground",
                            )}
                          >
                            <Icon className={cn("h-4 w-4", active && "text-accent-hover")} />
                            <span className="font-semibold">{t(opt.labelKey)}</span>
                            <span className="text-xs opacity-80">{opt.hint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Form
                    className="flex flex-col gap-2.5 border-t border-border pt-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyFilter({ minPrice: minPriceDraft, maxPrice: maxPriceDraft });
                    }}
                  >
                    <Label className="mb-0">{t("trips.filters.priceRange")}</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {PRICE_PRESETS.map((preset) => {
                        const isPresetActive =
                          minPrice === preset.min && maxPrice === preset.max;
                        return (
                          <button
                            key={preset.labelKey}
                            type="button"
                            onClick={() =>
                              applyFilter({
                                minPrice: isPresetActive ? "" : preset.min,
                                maxPrice: isPresetActive ? "" : preset.max,
                              })
                            }
                            className={cn(
                              "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                              isPresetActive
                                ? "border-foreground/50 bg-surface-hover text-foreground"
                                : "border-border bg-surface-muted text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {t(preset.labelKey)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        id="min-price"
                        type="number"
                        min={0}
                        placeholder={t("trips.filters.priceFrom")}
                        value={minPriceDraft}
                        onChange={(e) => setMinPriceDraft(e.target.value)}
                        className="h-9 text-xs"
                      />
                      <span className="text-muted-foreground">-</span>
                      <Input
                        id="max-price"
                        type="number"
                        min={0}
                        placeholder={t("trips.filters.priceTo")}
                        value={maxPriceDraft}
                        onChange={(e) => setMaxPriceDraft(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <FieldError id="min-price" />
                    <FieldError id="max-price" />
                    <Button type="submit" variant="outline" size="sm">
                      {t("trips.filters.applyPrice")}
                    </Button>
                  </Form>
                </CardContent>
              </Card>
            </div>
          </aside>

          {/* Right Results Column */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-foreground">
                  <span>{originLabel}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  <span>{destinationLabel}</span>
                </h1>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  {t("trips.results.departureDate")} <strong className="text-foreground">{formatDay(date)}</strong>{" "}
                  &middot; {t("trips.results.foundPrefix")} <strong className="text-primary">{total}</strong>{" "}
                  {t("trips.results.foundSuffix")}
                </p>
              </div>

              {/* Sort pills on desktop, select on mobile */}
              <div className="sm:hidden">
                <Select value={sort} onChange={(e) => applyFilter({ sort: e.target.value })}>
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value || "default"} value={opt.value}>
                      {t("trips.sort.prefix", { label: t(opt.labelKey) })}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="hidden shrink-0 flex-wrap items-center gap-1 sm:flex">
                {SORT_OPTIONS.map((opt) => {
                  const active = sort === opt.value;
                  return (
                    <button
                      key={opt.value || "default"}
                      type="button"
                      onClick={() => applyFilter({ sort: opt.value })}
                      className={cn(
                        "cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-surface-hover text-foreground"
                          : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                      )}
                    >
                      {t(opt.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            <ErrorBanner message={loadError} />

            {!trips && !loadError && (
              <div className="flex flex-col gap-3">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            )}

            {trips && trips.length === 0 && (
              <EmptyState
                icon={TrainFront}
                title={t("trips.results.emptyTitle")}
                description={t(hasActiveFilters ? "trips.results.emptyFiltered" : "trips.results.emptyDay", { date: formatDay(date) })}
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      {t("trips.filters.clearAll")}
                    </Button>
                  ) : (
                    <NearestDays origin={origin} destination={destination} date={date} onPick={setSearchDate} />
                  )
                }
              />
            )}

            <div className="flex flex-col gap-3.5">
              {trips?.map((trip) => (
                <TripResultCard
                  key={trip.tripId}
                  trip={trip}
                  origin={origin}
                  destination={destination}
                  date={date}
                  carry={tripCarry}
                />
              ))}
            </div>

            {trips && trips.length > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t("trips.results.prevPage")}
                </Button>
                <span className="text-sm font-medium text-muted-foreground">
                  {t("trips.results.page")} <strong className="text-foreground">{page}</strong> / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  {t("trips.results.nextPage")}
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
