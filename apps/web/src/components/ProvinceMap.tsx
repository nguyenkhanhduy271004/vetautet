"use client";

import { useMemo, useState } from "react";
import type { Station } from "@/types/api";
import { nearestStation, railwayBetween, toPoints } from "@/lib/stations";
import { ARCHIPELAGOS, MAP_HEIGHT, MAP_WIDTH, PROVINCES, RAILWAY, STATION_PLACES } from "@/lib/vietnam-map";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";

/** Finds the station for a home province, from the map or from the list, and puts it in the search form. */
export function ProvinceMap({
  stations,
  origin,
  destination,
  onChoose,
}: {
  stations: Station[];
  origin: string;
  destination: string;
  onChoose: (end: "origin" | "destination", code: string) => void;
}) {
  const { t } = useI18n();
  const [provinceId, setProvinceId] = useState("");
  const province = PROVINCES.find((p) => p.id === provinceId) ?? null;
  const near = province ? nearestStation(province, stations) : null;
  const pins = useMemo(() => stations.filter((s) => STATION_PLACES[s.code]), [stations]);
  const served = useMemo(() => new Set(pins.map((s) => STATION_PLACES[s.code].province)), [pins]);
  const route = origin && destination ? railwayBetween(origin, destination) : null;

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:items-center md:gap-12">
      <div>
        <h2 className="text-2xl font-semibold text-foreground">{t("home.map.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("home.map.subtitle")}</p>

        <div className="mt-6 max-w-sm">
          <Label htmlFor="home-province" className="mb-2">
            {t("home.map.province")}
          </Label>
          <Select id="home-province" value={provinceId} onChange={(e) => setProvinceId(e.target.value)} className="h-12 text-base">
            <option value="">{t("home.map.choose")}</option>
            {PROVINCES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="mt-4 min-h-24" aria-live="polite">
          {province && near && (
            <>
              <p className="text-foreground">
                {near.inside
                  ? t("home.map.inside", { station: near.station.name })
                  : t("home.map.nearest", { station: near.station.name, km: near.km })}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => onChoose("origin", near.station.code)}>
                  {t("home.map.setFrom", { station: near.station.name })}
                </Button>
                <Button type="button" variant="outline" onClick={() => onChoose("destination", near.station.code)}>
                  {t("home.map.setTo", { station: near.station.name })}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* The select above is the keyboard and screen-reader way in; the map is the same choice by pointer. */}
      <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="mx-auto w-full max-w-[26rem]" aria-hidden="true">
        {PROVINCES.map((p) => (
          <path
            key={p.id}
            d={p.d}
            onClick={() => setProvinceId(p.id)}
            className={cn(
              "cursor-pointer stroke-background transition-[fill] duration-150",
              p.id === provinceId
                ? "fill-map-selected"
                : served.has(p.id)
                  ? "fill-map-served hover:fill-map-selected/60"
                  : "fill-map-land hover:fill-map-selected/60",
            )}
            strokeWidth={0.8}
          >
            <title>{p.name}</title>
          </path>
        ))}
        {ARCHIPELAGOS.map(({ name, box: [x, y, w, h], islands }) => (
          <g key={name}>
            <rect x={x} y={y} width={w} height={h} rx={4} className="fill-none stroke-border-strong" />
            {islands.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r={1.8} className="fill-primary" />
            ))}
            <text x={x + w / 2} y={y - 5} textAnchor="middle" fontSize={12} className="fill-muted-foreground">
              {name}
            </text>
          </g>
        ))}
        <g className="pointer-events-none">
          <polyline points={toPoints(RAILWAY)} className="fill-none stroke-primary" strokeWidth={1.6} strokeDasharray="4 3" />
          {route && (
            <polyline points={toPoints(route)} className="fill-none stroke-accent" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
          )}
          {pins.map((s) => {
            const { x, y } = STATION_PLACES[s.code];
            const on = s.code === origin || s.code === destination;
            return (
              <g key={s.code}>
                <circle
                  cx={x}
                  cy={y}
                  r={on ? 6 : 5}
                  strokeWidth={2}
                  className={on ? "fill-accent stroke-background" : "fill-background stroke-primary"}
                />
                <text
                  x={x + 10}
                  y={y + 5}
                  fontSize={14}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className={cn("stroke-background font-semibold", on ? "fill-accent" : "fill-primary")}
                >
                  {s.name}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
