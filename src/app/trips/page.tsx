"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  TrainFront,
  Wallet,
} from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type {
  PriceCalendarEntry,
  PriceCalendarResponse,
  Station,
  StationsResponse,
  TripSearchResponse,
  TripSearchResult,
} from "@/types/api";
import { formatDayMonth, formatDuration, formatTime, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { cn } from "@/components/ui/cn";

const TIME_OF_DAY_OPTIONS = [
  { value: "MORNING", label: "Sáng", hint: "06:00 - 12:00", icon: Sunrise },
  { value: "AFTERNOON", label: "Trưa", hint: "12:00 - 18:00", icon: Sun },
  { value: "EVENING", label: "Tối", hint: "18:00 - 24:00", icon: Sunset },
  { value: "NIGHT", label: "Đêm", hint: "00:00 - 06:00", icon: Moon },
] as const;

const SORT_OPTIONS = [
  { value: "", label: "Giờ khởi hành" },
  { value: "PRICE_ASC", label: "Giá tăng dần" },
  { value: "PRICE_DESC", label: "Giá giảm dần" },
  { value: "DEPARTURE_ASC", label: "Giờ khởi hành" },
  { value: "DURATION_ASC", label: "Thời gian di chuyển" },
] as const;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export default function TripsPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <TripsPageInner />
    </Suspense>
  );
}

function TripsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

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

  const hasQuery = !!(origin && destination && date);

  // --- Editable search bar (origin / destination / date) ---
  const [stations, setStations] = useState<Station[] | null>(null);
  const [originDraft, setOriginDraft] = useState(origin);
  const [destinationDraft, setDestinationDraft] = useState(destination);
  const [dateDraft, setDateDraft] = useState(date || todayIso());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync edit-bar drafts when the URL query changes
    setOriginDraft(origin);
    setDestinationDraft(destination);
    setDateDraft(date || todayIso());
  }, [origin, destination, date]);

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

  const totalPages = Math.max(1, Math.ceil(total / limit));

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
    const next = new URLSearchParams();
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

  const originLabel = trips?.[0]?.originName ?? origin;
  const destinationLabel = trips?.[0]?.destinationName ?? destination;

  if (!hasQuery) {
    return (
      <EmptyState
        icon={Search}
        title="Thiếu thông tin tìm kiếm"
        description="Vui lòng chọn ga đi, ga đến và ngày đi từ trang chủ."
        action={
          <Link href="/" className="text-sm font-medium text-primary hover:underline">
            Quay lại trang tìm kiếm
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleEditSearch}
            className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_1fr_auto_auto]"
          >
            <div>
              <Label htmlFor="edit-origin">Ga đi</Label>
              <Select
                id="edit-origin"
                value={originDraft}
                onChange={(e) => setOriginDraft(e.target.value)}
                disabled={!stations}
              >
                <option value="">{stations ? "Chọn ga đi" : "Đang tải..."}</option>
                {stations?.map((s) => (
                  <option key={s.id} value={s.code} disabled={s.code === destinationDraft}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </Select>
            </div>
            <button
              type="button"
              onClick={swapDraft}
              title="Đổi chiều"
              className="flex h-10 w-10 items-center justify-center justify-self-center rounded-full border border-border-strong bg-surface text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
            <div>
              <Label htmlFor="edit-destination">Ga đến</Label>
              <Select
                id="edit-destination"
                value={destinationDraft}
                onChange={(e) => setDestinationDraft(e.target.value)}
                disabled={!stations}
              >
                <option value="">{stations ? "Chọn ga đến" : "Đang tải..."}</option>
                {stations?.map((s) => (
                  <option key={s.id} value={s.code} disabled={s.code === originDraft}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-date">Ngày đi</Label>
              <Input
                id="edit-date"
                type="date"
                value={dateDraft}
                onChange={(e) => setDateDraft(e.target.value)}
              />
            </div>
            <Button type="submit">
              <Search className="h-4 w-4" />
              Tìm lại
            </Button>
          </form>
        </CardContent>
      </Card>

      {calendar && calendar.length > 0 && (
        <div>
          <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Wallet className="h-3.5 w-3.5" /> Giá vé theo ngày
          </h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {calendar.map((entry) => {
              const isSelected = entry.date === date;
              const noTrips = entry.lowestPrice <= 0;
              return (
                <button
                  key={entry.date}
                  type="button"
                  disabled={noTrips}
                  onClick={() => setSearchDate(entry.date)}
                  className={cn(
                    "flex shrink-0 flex-col items-center gap-0.5 rounded-lg border px-3 py-2 text-xs transition-colors",
                    isSelected
                      ? "border-primary bg-primary-light text-primary"
                      : "border-border bg-surface text-muted-foreground hover:bg-surface-hover",
                    noTrips && "cursor-not-allowed opacity-40",
                  )}
                >
                  <span className="font-semibold">{formatDayMonth(entry.date)}</span>
                  <span>{noTrips ? "Hết vé" : formatVnd(entry.lowestPrice)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground lg:hidden"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Bộ lọc &amp; sắp xếp
            </span>
            <span className="text-xs text-muted-foreground">
              {filtersOpen ? "Ẩn" : "Hiện"}
            </span>
          </button>

          <div className={cn("flex-col gap-4", filtersOpen ? "flex" : "hidden", "lg:flex")}>
            <Card>
              <CardContent className="flex flex-col gap-4 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Bộ lọc
                  </h3>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Xóa lọc
                    </button>
                  )}
                </div>

                <div>
                  <Label htmlFor="seatClass">Hạng ghế</Label>
                  <Select
                    id="seatClass"
                    value={seatClass}
                    onChange={(e) => applyFilter({ seatClass: e.target.value })}
                  >
                    <option value="">Tất cả hạng ghế</option>
                    {seatClassOptions.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </Select>
                </div>

                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyFilter({ minPrice: minPriceDraft, maxPrice: maxPriceDraft });
                  }}
                >
                  <Label>Khoảng giá (₫)</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={0}
                      placeholder="Từ"
                      value={minPriceDraft}
                      onChange={(e) => setMinPriceDraft(e.target.value)}
                      className="h-9"
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Đến"
                      value={maxPriceDraft}
                      onChange={(e) => setMaxPriceDraft(e.target.value)}
                      className="h-9"
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm">
                    Áp dụng
                  </Button>
                </form>

                <div>
                  <Label>Giờ khởi hành</Label>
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
                            "flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs transition-colors",
                            active
                              ? "border-primary bg-primary-light text-primary"
                              : "border-border bg-surface text-muted-foreground hover:bg-surface-hover",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="font-medium">{opt.label}</span>
                          <span className="text-[10px] opacity-80">{opt.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </aside>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-foreground">
                {originLabel} <ArrowRight className="inline h-4 w-4 text-muted-foreground" />{" "}
                {destinationLabel}
              </h1>
              <p className="text-sm text-muted-foreground">
                {formatDayMonth(date)} &middot; {total} chuyến tìm thấy
              </p>
            </div>
            <div className="w-48">
              <Select value={sort} onChange={(e) => applyFilter({ sort: e.target.value })}>
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value || "default"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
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
              title="Không tìm thấy chuyến tàu phù hợp"
              description="Hãy thử đổi ngày đi hoặc bỏ bớt bộ lọc."
            />
          )}

          <div className="flex flex-col gap-3">
            {trips?.map((trip) => (
              <TripCard key={trip.tripId} trip={trip} origin={origin} destination={destination} date={date} />
            ))}
          </div>

          {trips && trips.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Trước
              </Button>
              <span className="text-sm text-muted-foreground">
                Trang {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Sau
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TripCard({
  trip,
  origin,
  destination,
  date,
}: {
  trip: TripSearchResult;
  origin: string;
  destination: string;
  date: string;
}) {
  const params = new URLSearchParams({ origin, destination, date });
  return (
    <Card className="transition-shadow hover:shadow-[var(--shadow-card-hover)]">
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center gap-2">
            <TrainFront className="h-4 w-4 text-primary" />
            <span className="font-semibold text-foreground">{trip.trainName}</span>
            <Badge variant="neutral">{trip.seatClasses?.length ?? 0} hạng ghế</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-foreground">{formatTime(trip.departureTime)}</span>
              <span className="text-muted-foreground">{trip.originName} ({trip.originCode})</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {formatDuration(trip.departureTime, trip.arrivalTime)}
              <ArrowRight className="h-3.5 w-3.5" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-foreground">{formatTime(trip.arrivalTime)}</span>
              <span className="text-muted-foreground">
                {trip.destinationName} ({trip.destinationCode})
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Từ</p>
            <p className="text-xl font-bold text-foreground">{formatVnd(trip.lowestPrice)}</p>
          </div>
          <Link
            href={`/trips/${trip.tripId}?${params.toString()}`}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
          >
            Chọn
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
