"use client";

import { ArrowLeftRight, Calendar, MapPin, Search } from "lucide-react";
import type { Station } from "@/types/api";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/DateField";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import { isoDay } from "@/lib/date-range";

interface TripSearchFormProps {
  stations: Station[] | null;
  origin: string;
  destination: string;
  date: string;
  minDate?: string;
  onOriginChange: (value: string) => void;
  onDestinationChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onSwap: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel?: string;
  variant?: "hero" | "compact";
}

export function TripSearchForm({
  stations,
  origin,
  destination,
  date,
  minDate,
  onOriginChange,
  onDestinationChange,
  onDateChange,
  onSwap,
  onSubmit,
  submitLabel,
  variant = "hero",
}: TripSearchFormProps) {
  const { t } = useI18n();
  const isHero = variant === "hero";

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        "grid grid-cols-1 items-end gap-3",
        isHero
          ? "lg:grid-cols-[1.2fr_auto_1.2fr_0.95fr_auto]"
          : "md:grid-cols-[1fr_auto_1fr_0.9fr_auto]",
      )}
    >
      <div className="min-w-0">
        <Label
          htmlFor={`search-origin-${variant}`}
          className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground"
        >
          <MapPin className="h-4 w-4" strokeWidth={1.5} />
          {t("trips.search.origin")}
        </Label>
        <Select
          id={`search-origin-${variant}`}
          value={origin}
          onChange={(e) => onOriginChange(e.target.value)}
          disabled={!stations}
          required
          className={cn(isHero && "h-12 text-base font-medium")}
        >
          <option value="">{stations ? t("trips.search.selectOrigin") : t("trips.search.loadingStations")}</option>
          {stations?.map((s) => (
            <option key={s.id} value={s.code} disabled={s.code === destination}>
              {s.name} ({s.code})
            </option>
          ))}
        </Select>
      </div>

      <div className="flex justify-center pb-0.5">
        <button
          type="button"
          onClick={onSwap}
          title={t("trips.search.swapTitle")}
          aria-label={t("trips.search.swapAria")}
          className={cn(
            "flex cursor-pointer items-center justify-center rounded-lg border border-border-strong bg-surface text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground",
            isHero ? "h-12 w-12" : "h-10 w-10",
          )}
        >
          <ArrowLeftRight className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="min-w-0">
        <Label
          htmlFor={`search-destination-${variant}`}
          className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground"
        >
          <MapPin className="h-4 w-4" strokeWidth={1.5} />
          {t("trips.search.destination")}
        </Label>
        <Select
          id={`search-destination-${variant}`}
          value={destination}
          onChange={(e) => onDestinationChange(e.target.value)}
          disabled={!stations}
          required
          className={cn(isHero && "h-12 text-base font-medium")}
        >
          <option value="">{stations ? t("trips.search.selectDestination") : t("trips.search.loadingStations")}</option>
          {stations?.map((s) => (
            <option key={s.id} value={s.code} disabled={s.code === origin}>
              {s.name} ({s.code})
            </option>
          ))}
        </Select>
      </div>

      <div className="min-w-0">
        <Label
          htmlFor={`search-date-${variant}`}
          className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground"
        >
          <Calendar className="h-4 w-4" strokeWidth={1.5} />
          {t("trips.search.date")}
        </Label>
        <DateField
          id={`search-date-${variant}`}
          min={minDate ?? isoDay(new Date())}
          value={date}
          origin={origin}
          destination={destination}
          onChange={onDateChange}
          className={cn(isHero && "h-12 text-base font-medium")}
        />
      </div>

      <Button
        type="submit"
        variant="accent"
        size={isHero ? "lg" : "md"}
        className={cn("w-full lg:w-auto", isHero ? "h-12 px-6 text-base" : "h-10 px-5")}
      >
        <Search className="h-4 w-4" strokeWidth={1.5} />
        {submitLabel ?? t("trips.search.submit")}
      </Button>
    </form>
  );
}
