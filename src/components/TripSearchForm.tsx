"use client";

import { ArrowLeftRight, Calendar, MapPin, Search } from "lucide-react";
import type { Station } from "@/types/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { cn } from "@/components/ui/cn";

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
  submitLabel = "Tìm chuyến tàu",
  variant = "hero",
}: TripSearchFormProps) {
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
          className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          <MapPin className="h-3.5 w-3.5 text-primary" />
          Ga đi
        </Label>
        <Select
          id={`search-origin-${variant}`}
          value={origin}
          onChange={(e) => onOriginChange(e.target.value)}
          disabled={!stations}
          required
          className={cn(isHero && "h-12 text-base font-medium")}
        >
          <option value="">{stations ? "Chọn ga khởi hành" : "Đang tải danh sách ga..."}</option>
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
          title="Đổi ga đi / ga đến"
          aria-label="Đổi chiều ga đi và ga đến"
          className={cn(
            "flex cursor-pointer items-center justify-center rounded-full border border-border-strong bg-surface text-primary shadow-sm transition-all hover:border-primary hover:bg-primary-light",
            isHero ? "h-11 w-11" : "h-10 w-10",
          )}
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>
      </div>

      <div className="min-w-0">
        <Label
          htmlFor={`search-destination-${variant}`}
          className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          <MapPin className="h-3.5 w-3.5 text-accent" />
          Ga đến
        </Label>
        <Select
          id={`search-destination-${variant}`}
          value={destination}
          onChange={(e) => onDestinationChange(e.target.value)}
          disabled={!stations}
          required
          className={cn(isHero && "h-12 text-base font-medium")}
        >
          <option value="">{stations ? "Chọn ga đích" : "Đang tải danh sách ga..."}</option>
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
          className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          <Calendar className="h-3.5 w-3.5 text-primary" />
          Ngày khởi hành
        </Label>
        <Input
          id={`search-date-${variant}`}
          type="date"
          min={minDate}
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          required
          className={cn(isHero && "h-12 text-base font-medium")}
        />
      </div>

      <Button
        type="submit"
        variant="accent"
        size={isHero ? "lg" : "md"}
        className={cn("w-full lg:w-auto", isHero ? "h-12 px-7 text-base" : "h-10 px-5")}
      >
        <Search className="h-4 w-4" />
        {submitLabel}
      </Button>
    </form>
  );
}
