"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Armchair,
  Check,
  RefreshCw,
  X,
} from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import { coachLayout, splitSeat, type CoachLayout } from "@/lib/seat-layout";
import type { SeatClassOption, SeatInfo, SeatMapResponse } from "@/types/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import type { MessageKey, MessageParams } from "@/i18n/translate";

type TranslateFn = (key: MessageKey, params?: MessageParams) => string;

/** Seat class labels come from the catalog as raw text; known ones get a translated label. */
const SEAT_CLASS_KEYS: Record<string, MessageKey> = {
  "Ghế ngồi mềm": "trips.seatClasses.softSeat",
  "Giường nằm khoang 4": "trips.seatClasses.sleeper4",
};

/** Human label for a seat class code/label, falling back to the raw value for unknown classes. */
export function seatClassLabel(t: TranslateFn, raw: string | null | undefined): string {
  if (!raw) return "";
  const key = SEAT_CLASS_KEYS[raw.trim()];
  return key ? t(key) : raw;
}

export interface UseSeatMapResult {
  seats: SeatInfo[] | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * Fetches live seat availability for a ticket item (`GET /tickets/:ticketItemId/seats`),
 * scoping loaded data to the active `ticketItemId` so switching classes never flashes stale seats.
 */
export function useSeatMap(
  ticketItemId: string | number | null | undefined,
  externalRefreshKey = 0,
  onLoaded?: (seats: SeatInfo[], ticketKey: string) => void,
): UseSeatMapResult {
  const ticketKey =
    ticketItemId === null || ticketItemId === undefined || ticketItemId === ""
      ? ""
      : String(ticketItemId);

  const [loadedData, setLoadedData] = useState<{
    ticketKey: string;
    seats: SeatInfo[];
  } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    ticketKey: string;
    message: string;
  } | null>(null);
  const [manualRefreshKey, setManualRefreshKey] = useState(0);

  const onLoadedRef = useRef(onLoaded);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  const refresh = useCallback(() => {
    setManualRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!ticketKey) return;

    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- track active fetch key before async request
    setLoadingKey(ticketKey);
    setErrorState(null);

    apiGet<SeatMapResponse>(`/tickets/${encodeURIComponent(ticketKey)}/seats`)
      .then((data) => {
        if (cancelled) return;
        const nextSeats = data.seats ?? [];
        setLoadedData({ ticketKey, seats: nextSeats });
        onLoadedRef.current?.(nextSeats, ticketKey);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorState({ ticketKey, message: getErrorMessage(err) });
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingKey((prev) => (prev === ticketKey ? null : prev));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ticketKey, externalRefreshKey, manualRefreshKey]);

  const seats = loadedData && loadedData.ticketKey === ticketKey ? loadedData.seats : null;
  const loading = loadingKey === ticketKey && ticketKey !== "";
  const error = errorState && errorState.ticketKey === ticketKey ? errorState.message : null;

  return { seats, loading, error, refresh };
}

export interface UseSeatSelectionResult {
  seats: SeatInfo[] | null;
  loading: boolean;
  error: string | null;
  selectedSeats: string[];
  autoAssign: boolean;
  effectiveAutoAssign: boolean;
  hasSeatMap: boolean;
  isSeatsReady: boolean;
  seatValidationMessage: string | null;
  takenNotice: string | null;
  toggleSeat: (seatNumber: string) => void;
  clearSeats: () => void;
  setAutoAssign: (auto: boolean) => void;
  clampToQuantity: (nextQuantity: number) => void;
  refreshSeats: () => void;
}

/**
 * Manages seat-map fetching, manual/auto-assign selection state, quantity clamping,
 * and pruning seats that become unavailable after a race-condition refresh.
 */
export function useSeatSelection(
  ticketItemId: string | number | null | undefined,
  quantity: number,
): UseSeatSelectionResult {
  const ticketKey =
    ticketItemId === null || ticketItemId === undefined || ticketItemId === ""
      ? ""
      : String(ticketItemId);

  const { t } = useI18n();
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectionState, setSelectionState] = useState<{
    ticketKey: string;
    seats: string[];
    autoAssign: boolean;
    takenNotice: string | null;
  }>({
    ticketKey,
    seats: [],
    autoAssign: false,
    takenNotice: null,
  });

  const handleSeatsLoaded = useCallback((loadedSeats: SeatInfo[], loadedKey: string) => {
    const availableSet = new Set(
      loadedSeats.filter((s) => s.available).map((s) => s.seatNumber),
    );
    setSelectionState((prev) => {
      if (prev.ticketKey !== loadedKey || prev.seats.length === 0) return prev;
      const kept = prev.seats.filter((sn) => availableSet.has(sn));
      const removed = prev.seats.filter((sn) => !availableSet.has(sn));
      if (removed.length === 0) return prev;
      return {
        ...prev,
        seats: kept,
        takenNotice: t("booking.seatMap.takenNotice", { seats: removed.join(", ") }),
      };
    });
  }, [t]);

  const { seats, loading, error, refresh } = useSeatMap(
    ticketItemId,
    refreshKey,
    handleSeatsLoaded,
  );

  const scopedState = useMemo(() => {
    if (selectionState.ticketKey === ticketKey) return selectionState;
    return {
      ticketKey,
      seats: [],
      autoAssign: false,
      takenNotice: null,
    };
  }, [selectionState, ticketKey]);

  const availableSet = useMemo(() => {
    if (!seats) return null;
    return new Set(seats.filter((s) => s.available).map((s) => s.seatNumber));
  }, [seats]);

  const selectedSeats = useMemo(() => {
    const sliced = scopedState.seats.slice(0, Math.max(0, quantity));
    if (!availableSet) return sliced;
    return sliced.filter((sn) => availableSet.has(sn));
  }, [scopedState.seats, quantity, availableSet]);

  const hasSeatMap = seats !== null && seats.length > 0;
  const effectiveAutoAssign = scopedState.autoAssign || (seats !== null && seats.length === 0);

  const isSeatsReady = useMemo(() => {
    if (loading) return false;
    if (effectiveAutoAssign) return true;
    if (!hasSeatMap) return false;
    return selectedSeats.length === quantity;
  }, [loading, effectiveAutoAssign, hasSeatMap, selectedSeats.length, quantity]);

  const seatValidationMessage = useMemo(() => {
    if (loading) return t("booking.seatMap.loading");
    if (effectiveAutoAssign) return null;
    if (error) {
      return t("booking.seatMap.loadFailedHint");
    }
    if (hasSeatMap && selectedSeats.length !== quantity) {
      return t("booking.seatMap.selectAllHint", { quantity, selected: selectedSeats.length });
    }
    return null;
  }, [loading, effectiveAutoAssign, error, hasSeatMap, selectedSeats.length, quantity, t]);

  const toggleSeat = useCallback(
    (seatNumber: string) => {
      setSelectionState((prev) => {
        const base =
          prev.ticketKey === ticketKey
            ? prev
            : { ticketKey, seats: [], autoAssign: false, takenNotice: null };

        const current = base.seats.slice(0, quantity);
        let nextSeats: string[];

        if (quantity <= 1) {
          nextSeats = current[0] === seatNumber ? [] : [seatNumber];
        } else if (current.includes(seatNumber)) {
          nextSeats = current.filter((s) => s !== seatNumber);
        } else if (current.length < quantity) {
          nextSeats = [...current, seatNumber];
        } else {
          nextSeats = current;
        }

        return {
          ticketKey,
          seats: nextSeats,
          autoAssign: false,
          takenNotice: null,
        };
      });
    },
    [ticketKey, quantity],
  );

  const clearSeats = useCallback(() => {
    setSelectionState((prev) => ({
      ticketKey,
      seats: [],
      autoAssign: prev.ticketKey === ticketKey ? prev.autoAssign : false,
      takenNotice: null,
    }));
  }, [ticketKey]);

  const setAutoAssign = useCallback(
    (auto: boolean) => {
      setSelectionState((prev) => ({
        ticketKey,
        seats: auto ? [] : prev.ticketKey === ticketKey ? prev.seats : [],
        autoAssign: auto,
        takenNotice: null,
      }));
    },
    [ticketKey],
  );

  const clampToQuantity = useCallback(
    (nextQuantity: number) => {
      setSelectionState((prev) => {
        if (prev.ticketKey !== ticketKey) return prev;
        if (prev.seats.length <= nextQuantity) return prev;
        return {
          ...prev,
          seats: prev.seats.slice(0, Math.max(0, nextQuantity)),
        };
      });
    },
    [ticketKey],
  );

  const refreshSeats = useCallback(() => {
    setRefreshKey((k) => k + 1);
    refresh();
  }, [refresh]);

  return {
    seats,
    loading,
    error,
    selectedSeats,
    autoAssign: scopedState.autoAssign,
    effectiveAutoAssign,
    hasSeatMap,
    isSeatsReady,
    seatValidationMessage,
    takenNotice: scopedState.takenNotice,
    toggleSeat,
    clearSeats,
    setAutoAssign,
    clampToQuantity,
    refreshSeats,
  };
}

/**
 * Interactive Vietnamese-railways style coach chart (seats around an aisle, or berths by compartment)
 * supporting manual seat picking and an all-or-nothing auto-assign toggle.
 */
export function SeatMap({
  seats,
  loading,
  error,
  quantity,
  selectedSeats,
  autoAssign,
  seatClassName,
  price,
  takenNotice,
  onToggleSeat,
  onClearSeats,
  onAutoAssignChange,
  onRefresh,
}: {
  seats: SeatInfo[] | null;
  loading: boolean;
  error: string | null;
  quantity: number;
  selectedSeats: string[];
  autoAssign: boolean;
  seatClassName?: string;
  price?: number;
  takenNotice?: string | null;
  onToggleSeat: (seatNumber: string) => void;
  onClearSeats: () => void;
  onAutoAssignChange: (auto: boolean) => void;
  onRefresh: () => void;
}) {
  const { t } = useI18n();
  const { formatVnd } = useFormat();
  const seatClassText = seatClassLabel(t, seatClassName);
  const [capacityHint, setCapacityHint] = useState<string | null>(null);

  const layout = useMemo(() => coachLayout(seats ?? [], seatClassName), [seats, seatClassName]);
  const coach = seats?.length ? splitSeat(seats[0].seatNumber).coach : "";

  const availableCount = useMemo(
    () => (seats ? seats.filter((s) => s.available).length : 0),
    [seats],
  );

  const selectedIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedSeats.forEach((sn, idx) => map.set(sn, idx));
    return map;
  }, [selectedSeats]);

  const hasSeats = !!seats && seats.length > 0;
  const effectiveAuto = autoAssign || (seats !== null && seats.length === 0);
  const missingCount = Math.max(0, quantity - selectedSeats.length);
  const isComplete = !effectiveAuto && selectedSeats.length === quantity && hasSeats;

  const handleSeatClick = (seat: SeatInfo) => {
    if (!seat.available || effectiveAuto) return;

    const alreadySelected = selectedIndexMap.has(seat.seatNumber);
    if (!alreadySelected && quantity > 1 && selectedSeats.length >= quantity) {
      setCapacityHint(
        t("booking.seatMap.capacityHint", { quantity }),
      );
      return;
    }

    setCapacityHint(null);
    onToggleSeat(seat.seatNumber);
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface-muted/60 p-2 sm:p-4">
      {/* Top Bar: Header + Mode Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Armchair className="h-4 w-4 text-muted-foreground" />
              {t("booking.seatMap.title")}
            </span>
            {seatClassName && <Badge variant="primary">{seatClassText}</Badge>}
          </div>
          {seats && seats.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {t("booking.seatMap.availablePrefix")} <strong className="text-foreground">{availableCount}</strong>
              {t("booking.seatMap.availableSuffix", { total: seats.length })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSeats && (
            <div
              role="group"
              aria-label={t("booking.seatMap.modeAria")}
              className="inline-flex rounded-lg border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setCapacityHint(null);
                  onAutoAssignChange(false);
                }}
                className={cn(
                  "cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  !effectiveAuto
                    ? "bg-surface-hover text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t("booking.seatMap.pickOnMap")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCapacityHint(null);
                  onAutoAssignChange(true);
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  effectiveAuto
                    ? "bg-surface-hover text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t("booking.seatMap.systemPicks")}
              </button>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            title={t("booking.seatMap.refresh")}
            aria-label={t("booking.seatMap.refresh")}
            className="h-8 shrink-0 px-2.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Race-condition / taken seat warning */}
      {takenNotice && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted px-4 py-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{takenNotice}</span>
        </div>
      )}

      {/* Fetch Error State */}
      {error && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-danger/30 bg-danger-light p-3.5 text-xs text-danger sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t("booking.seatMap.loadFailed", { error })}</span>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
              {t("common.retry")}
            </Button>
            {!effectiveAuto && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onAutoAssignChange(true)}
              >
                {t("booking.seatMap.letSystemPick")}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !seats && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="mx-auto flex w-full max-w-sm flex-col gap-2 py-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_28px_1fr_1fr] gap-2">
                <Skeleton className="h-10 rounded-lg" />
                <Skeleton className="h-10 rounded-lg" />
                <div />
                <Skeleton className="h-10 rounded-lg" />
                <Skeleton className="h-10 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty seat map fallback */}
      {!loading && !error && seats && seats.length === 0 && (
        <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface px-4 py-3 text-xs text-muted-foreground">
          <Armchair className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span>
            {t("booking.seatMap.noMapBefore")}{" "}
            <strong className="text-foreground">{quantity}</strong> {t("booking.seatMap.noMapAfter")}
          </span>
        </div>
      )}

      {/* Auto-assign banner when user opted in */}
      {hasSeats && effectiveAuto && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-muted px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-foreground">
            <Armchair className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div>
              <p className="font-semibold">{t("booking.seatMap.autoOnTitle")}</p>
              <p className="mt-0.5 text-muted-foreground">
                {t("booking.seatMap.autoOnDescription", { quantity })}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAutoAssignChange(false)}
            className="shrink-0 bg-surface"
          >
            {t("booking.seatMap.switchToManual")}
          </Button>
        </div>
      )}

      {/* Interactive Seat Grid (visible in manual mode when seats exist) */}
      {hasSeats && !effectiveAuto && (
        <>
          {/* Legend + Selection Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <span className="h-4 w-4 rounded border border-muted-foreground/60! bg-surface" />
                {t("booking.seatMap.legendAvailable")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-primary bg-primary text-primary-foreground">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
                {t("booking.seatMap.legendSelected")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="h-4 w-4 rounded bg-seat-booked" />
                {t("booking.seatMap.legendBooked")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant={isComplete ? "success" : "warning"}>
                {t("booking.seatMap.selectedCount", { selected: selectedSeats.length, quantity })}
              </Badge>
              {selectedSeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCapacityHint(null);
                    onClearSeats();
                  }}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-semibold text-muted-foreground hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                  {t("booking.seatMap.clear")}
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface">
            <div className="border-b border-border px-4 py-3 text-center">
              <p className="font-semibold text-foreground">
                {coach && seatClassText
                  ? t("booking.seatMap.coach", { coach, seatClass: seatClassText })
                  : seatClassText || t("booking.seatMap.title")}
              </p>
              {price ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("booking.seatMap.priceEach")}{" "}
                  <strong className="tabular-nums text-accent">{formatVnd(price)}</strong>
                  {layout.kind === "berths" ? <> · {t("booking.seatMap.tierHint")}</> : null}
                </p>
              ) : null}
            </div>
            <CoachChart
              layout={layout}
              renderSeat={(seat, back) => (
                <SeatButton
                  seat={seat}
                  back={back}
                  selectedIndex={selectedIndexMap.get(seat.seatNumber) ?? -1}
                  showOrderBadge={quantity > 1}
                  onClick={() => handleSeatClick(seat)}
                />
              )}
            />
          </div>

          {/* Inline Selection Feedback / All-or-Nothing Helper */}
          {capacityHint && (
            <p className="text-xs font-medium text-warning">{capacityHint}</p>
          )}

          {availableCount < quantity ? (
            <div className="flex flex-col gap-2 rounded-lg border border-danger/30 bg-danger-light px-3.5 py-2.5 text-xs text-danger sm:flex-row sm:items-center sm:justify-between">
              <span>
                {t("booking.seatMap.notEnoughPart1")} <strong>{availableCount}</strong>{" "}
                {t("booking.seatMap.notEnoughPart2")}{" "}
                <strong>{quantity}</strong> {t("booking.seatMap.notEnoughPart3")}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {selectedSeats.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-muted-foreground">{t("booking.seatMap.selectedSeats")}</span>
                  {selectedSeats.map((sn, idx) => (
                    <button
                      key={sn}
                      type="button"
                      onClick={() => {
                        setCapacityHint(null);
                        onToggleSeat(sn);
                      }}
                      title={t("booking.seatMap.deselectSeat", { seat: sn })}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-accent/40 bg-accent-light px-2 py-0.5 font-mono text-xs font-semibold text-accent-hover transition-colors hover:border-danger/30 hover:bg-danger-light hover:text-danger"
                    >
                      {quantity > 1 && <span className="opacity-75">{t("booking.seatMap.passengerShort", { n: idx + 1 })}</span>}
                      {sn}
                      <X className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-muted-foreground">
                  {t("booking.seatMap.clickToPick", { quantity })}
                </span>
              )}

              {!isComplete && (
                <span className="font-semibold text-warning">
                  {t("booking.seatMap.needMore", { count: missingCount })}{" "}
                  <button
                    type="button"
                    onClick={() => onAutoAssignChange(true)}
                    className="cursor-pointer underline hover:text-primary"
                  >
                    {t("booking.seatMap.letSystemPickShort")}
                  </button>
                  )
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** The coach lying on its side, like the railway's own chart. See lib/seat-layout for the numbering. */
function CoachChart({
  layout,
  renderSeat,
}: {
  layout: CoachLayout;
  renderSeat: (seat: SeatInfo, back?: "left" | "right") => ReactNode;
}) {
  const { t } = useI18n();

  if (layout.kind === "berths") {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,130px)] justify-center gap-y-5 px-2 py-5 sm:px-5">
        {layout.compartments.map((compartment, c) => (
          <div key={c}>
            <p className="pb-1.5 text-center text-xs text-muted-foreground">
              {t("booking.seatMap.compartment", { n: c + 1 })}
            </p>
            <div className="border-x-[3px] border-berth!">
              {compartment.map((tier, i) => (
                <div key={i} className="flex items-end gap-1.5 border-b-[3px] border-berth! px-1.5 pb-1 pt-2.5">
                  <span className="w-5 self-center text-xs text-muted-foreground">
                    {t("booking.seatMap.tier", { n: layout.tiers - i })}
                  </span>
                  {tier.map((seat, k) => (
                    <div key={k} className="h-11 w-10">
                      {seat && renderSeat(seat)}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Seats face the middle of the coach, where the two halves meet.
  const half = Math.ceil(layout.columns.length / 2);
  const line = (rows: number[]) =>
    rows.map((row) => (
      <div key={row} className="flex gap-1 sm:gap-1.5">
        {layout.columns.map((column, c) => {
          const seat = column[row];
          return (
            <div key={c} className={cn("h-11 min-w-6.5 flex-1", c === half && "ml-2 sm:ml-4")}>
              {seat && renderSeat(seat, c < half ? "left" : "right")}
            </div>
          );
        })}
      </div>
    ));
  return (
    <div className="overflow-x-auto px-2 py-5 sm:px-5">
      <div
        className="mx-auto flex flex-col gap-1.5"
        style={{ minWidth: layout.columns.length * 31, maxWidth: layout.columns.length * 56 }}
      >
        {line([0, 1])}
        <p className="py-1 text-center text-xs text-muted-foreground">{t("booking.seatMap.aisle")}</p>
        {line([2, 3])}
      </div>
    </div>
  );
}

function SeatButton({
  seat,
  back,
  selectedIndex,
  showOrderBadge,
  onClick,
}: {
  seat: SeatInfo;
  /** Side of the backrest; berths have none. */
  back?: "left" | "right";
  selectedIndex: number;
  showOrderBadge: boolean;
  onClick: () => void;
}) {
  const { t } = useI18n();
  const isSelected = selectedIndex >= 0;
  const available = seat.available;

  const stateLabel = !available
    ? t("booking.seatMap.stateBooked")
    : isSelected
      ? t("booking.seatMap.stateSelected", { n: selectedIndex + 1 })
      : t("booking.seatMap.stateAvailable");

  return (
    <button
      type="button"
      disabled={!available}
      onClick={onClick}
      aria-pressed={isSelected}
      aria-label={t("booking.seatMap.seatAria", { seat: seat.seatNumber, state: stateLabel })}
      title={t("booking.seatMap.seatTitle", { seat: seat.seatNumber, state: stateLabel })}
      className={cn(
        "relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-md border text-sm font-semibold leading-none tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
        !available && "cursor-not-allowed border-seat-booked! bg-seat-booked text-white",
        available &&
          !isSelected &&
          "cursor-pointer border-muted-foreground/60! bg-surface text-foreground hover:border-primary! hover:bg-primary-light",
        isSelected && "cursor-pointer border-primary! bg-primary text-primary-foreground hover:bg-primary-hover",
      )}
    >
      {back && (
        <span aria-hidden="true" className={cn("absolute inset-y-0 w-1 bg-seat-back", back === "left" ? "left-0" : "right-0")} />
      )}
      {splitSeat(seat.seatNumber).number}
      {isSelected && showOrderBadge && (
        <span aria-hidden="true" className="mt-0.5 text-[10px] font-medium">
          {t("booking.seatMap.passengerBadge", { n: selectedIndex + 1 })}
        </span>
      )}
    </button>
  );
}

/** The train as the seat-class picker: one coach per class on sale, the locomotive in front. */
export function CoachStrip({
  trainName,
  classes,
  selectedId,
  onSelect,
}: {
  trainName: string;
  classes: SeatClassOption[];
  selectedId: string | null;
  onSelect: (seatClass: SeatClassOption) => void;
}) {
  const { t } = useI18n();
  const { formatVnd } = useFormat();
  return (
    <div className="flex gap-1 overflow-x-auto p-1">
      {classes.map((sc) => {
        const id = String(sc.ticketItemId);
        const isFlash = sc.priceFlash > 0 && sc.priceFlash !== sc.priceOriginal;
        const selected = id === selectedId;
        const soldOut = sc.stockAvailable <= 0;
        const sleeper = /nằm/i.test(sc.seatClass);
        return (
          <button
            key={id}
            type="button"
            disabled={soldOut}
            aria-pressed={selected}
            onClick={() => onSelect(sc)}
            className={cn(
              "flex min-w-36 flex-1 cursor-pointer flex-col items-center border-b-[3px] pb-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              selected ? "border-primary!" : "border-transparent! hover:border-border-strong!",
              soldOut && "cursor-not-allowed opacity-50",
            )}
          >
            <svg viewBox="0 0 104 46" className={cn("h-14", selected ? "text-primary" : "text-coach-idle")} aria-hidden="true">
              <path d="M8 2h88a7 7 0 0 1 7 7v23H1V9a7 7 0 0 1 7-7z" fill="currentColor" />
              {(sleeper ? [10, 40, 70] : [8, 27, 46, 65, 84]).map((x) => (
                <rect key={x} x={x} y={10} width={sleeper ? 24 : 12} height={10} rx={2} className="fill-surface" />
              ))}
              <rect x={1} y={25} width={102} height={2.5} className="fill-surface" opacity={0.55} />
              {[17, 30, 74, 87].map((x) => (
                <circle key={x} cx={x} cy={38} r={5} className="fill-muted-foreground" />
              ))}
            </svg>
            <span className={cn("font-semibold", selected ? "text-primary" : "text-foreground")}>
              {seatClassLabel(t, sc.seatClass)}
            </span>
            <span className="tabular-nums">
              <span className={cn("font-semibold", isFlash ? "text-accent" : "text-foreground")}>
                {formatVnd(isFlash ? sc.priceFlash : sc.priceOriginal)}
              </span>
              {isFlash && (
                <span className="ml-1.5 text-xs text-muted-foreground line-through">{formatVnd(sc.priceOriginal)}</span>
              )}
            </span>
            {sc.promotionName && <span className="max-w-40 truncate text-xs text-accent">{sc.promotionName}</span>}
            <span className={cn("text-xs", !soldOut && sc.stockAvailable <= 5 ? "font-semibold text-warning" : "text-muted-foreground")}>
              {soldOut ? t("booking.detail.soldOut") : t("booking.detail.seatsLeft", { count: sc.stockAvailable })}
            </span>
          </button>
        );
      })}
      <div className="flex shrink-0 flex-col items-center text-sm">
        <svg viewBox="0 0 72 46" className="h-14" aria-hidden="true">
          <path d="M1 2h42c14 0 24 12 28 24v6H1z" className="fill-accent" />
          <path d="M44 9c8 1 14 7 17 13H44z" className="fill-surface" />
          <rect x={9} y={10} width={12} height={10} rx={2} className="fill-surface" />
          <rect x={26} y={10} width={12} height={10} rx={2} className="fill-surface" />
          {[14, 27, 49, 61].map((x) => (
            <circle key={x} cx={x} cy={38} r={5} className="fill-muted-foreground" />
          ))}
        </svg>
        <span className="font-semibold text-accent">{trainName}</span>
      </div>
    </div>
  );
}

/** Displays a passenger's assigned seat or auto-assign status badge. */
export function AssignedSeatBadge({
  seatNumber,
  autoAssign,
  emptyLabel,
  autoLabel,
}: {
  seatNumber?: string;
  autoAssign: boolean;
  emptyLabel?: string;
  autoLabel?: string;
}) {
  const { t } = useI18n();
  if (autoAssign) {
    return <Badge variant="info">{autoLabel ?? t("booking.seatMap.autoAssigned")}</Badge>;
  }
  if (seatNumber) {
    return (
      <Badge variant="accent" className="font-mono">
        {t("booking.seatMap.seat", { seat: seatNumber })}
      </Badge>
    );
  }
  return <Badge variant="warning">{emptyLabel ?? t("booking.seatMap.notSelected")}</Badge>;
}

/** Sidebar summary row + inline validation prompt for the all-or-nothing seat constraint. */
export function SeatSummaryRow({
  effectiveAutoAssign,
  selectedSeats,
}: {
  effectiveAutoAssign: boolean;
  selectedSeats: string[];
}) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{t("booking.seatMap.summarySeats")}</dt>
      <dd className="text-right font-semibold text-foreground">
        {effectiveAutoAssign ? (
          <span className="text-primary">{t("booking.seatMap.systemPicks")}</span>
        ) : selectedSeats.length > 0 ? (
          <span className="font-mono text-accent-hover">{selectedSeats.join(", ")}</span>
        ) : (
          <span className="text-warning">{t("booking.seatMap.summaryNotSelected")}</span>
        )}
      </dd>
    </div>
  );
}

/** Inline warning shown above Submit when manual seat picking is incomplete. */
export function SeatValidationAlert({
  seatSelection,
}: {
  seatSelection: Pick<
    UseSeatSelectionResult,
    "isSeatsReady" | "seatValidationMessage" | "hasSeatMap" | "loading" | "setAutoAssign"
  >;
}) {
  const { t } = useI18n();
  if (seatSelection.isSeatsReady || !seatSelection.seatValidationMessage) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted px-4 py-3 text-sm text-foreground">
      <span>{seatSelection.seatValidationMessage}</span>
      {seatSelection.hasSeatMap && !seatSelection.loading && (
        <button
          type="button"
          onClick={() => seatSelection.setAutoAssign(true)}
          className="w-fit cursor-pointer font-semibold underline hover:text-primary"
        >
          {t("booking.seatMap.letSystemPick")}
        </button>
      )}
    </div>
  );
}
