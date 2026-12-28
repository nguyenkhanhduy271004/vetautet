"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { HomeResponse, Promotion, Station } from "@/types/api";
import { ErrorBanner } from "@/components/ErrorBanner";
import { PromotionCard } from "@/components/PromotionCard";
import { ProvinceMap } from "@/components/ProvinceMap";
import { TripSearchForm } from "@/components/TripSearchForm";
import { useI18n } from "@/i18n/i18n-provider";
import { promotionPhase } from "@/lib/promotion";
import type { MessageKey } from "@/i18n/translate";

function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const TRUST_PILLARS: { title: MessageKey; description: MessageKey }[] = [
  { title: "home.pillars.pricing.title", description: "home.pillars.pricing.description" },
  { title: "home.pillars.hold.title", description: "home.pillars.hold.description" },
  { title: "home.pillars.payment.title", description: "home.pillars.payment.description" },
  { title: "home.pillars.tracking.title", description: "home.pillars.tracking.description" },
];

const BOOKING_GUIDE_STEPS: { num: string; title: MessageKey; desc: MessageKey }[] = [
  { num: "01", title: "home.steps.search.title", desc: "home.steps.search.desc" },
  { num: "02", title: "home.steps.choose.title", desc: "home.steps.choose.desc" },
  { num: "03", title: "home.steps.pay.title", desc: "home.steps.pay.desc" },
  { num: "04", title: "home.steps.receive.title", desc: "home.steps.receive.desc" },
];

function formatTicketDate(iso: string): string {
  if (!iso) return "--/--/----";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** The hero's one rich moment: a paper ticket that fills in live from the search form. */
function TicketPreview({
  originName,
  originCode,
  destinationName,
  destinationCode,
  date,
}: {
  originName: string | null;
  originCode: string;
  destinationName: string | null;
  destinationCode: string;
  date: string;
}) {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto w-full max-w-[420px] rotate-[-2deg]" aria-hidden="true">
      <div className="relative overflow-hidden rounded-2xl bg-[#fbf7ef] text-[#2a2118] shadow-[0_1px_2px_rgba(42,33,24,0.08),0_24px_48px_-16px_rgba(42,33,24,0.28)] ring-1 ring-[#2a2118]/10">
        <div className="flex items-center justify-between bg-[#7f1d1d] px-6 py-3 text-[#fbf7ef]">
          <span className="text-sm font-medium">{t("home.ticket.header")}</span>
          <span className="font-mono text-xs text-[#fbf7ef]/70">vetautet.vn</span>
        </div>

        <div className="px-6 pb-6 pt-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
            <div className="min-w-0">
              <p className="text-xs text-[#2a2118]/60">{t("home.ticket.origin")}</p>
              <p className="mt-1 font-mono text-3xl font-medium tabular-nums">
                {originCode || "---"}
              </p>
              <p className="mt-1 truncate text-sm">{originName ?? t("home.ticket.chooseOrigin")}</p>
            </div>
            <div className="mb-8 flex w-16 items-center">
              <span className="h-2 w-2 rounded-full border border-[#2a2118]/60" />
              <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,#2a2118_0_4px,transparent_4px_8px)] opacity-40" />
              <span className="h-2 w-2 rounded-full bg-[#7f1d1d]" />
            </div>
            <div className="min-w-0 text-right">
              <p className="text-xs text-[#2a2118]/60">{t("home.ticket.destination")}</p>
              <p className="mt-1 font-mono text-3xl font-medium tabular-nums">
                {destinationCode || "---"}
              </p>
              <p className="mt-1 truncate text-sm">{destinationName ?? t("home.ticket.chooseDestination")}</p>
            </div>
          </div>

          <div className="relative my-5">
            <span className="absolute -left-9 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-surface" />
            <span className="absolute -right-9 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-surface" />
            <div className="border-t border-dashed border-[#2a2118]/25" />
          </div>

          <div className="grid max-w-[75%] grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#2a2118]/60">{t("home.ticket.date")}</p>
              <p className="mt-1 font-mono tabular-nums">{formatTicketDate(date)}</p>
            </div>
            <div>
              <p className="text-xs text-[#2a2118]/60">{t("home.ticket.coach")}</p>
              <p className="mt-1 font-mono">--</p>
            </div>
            <div>
              <p className="text-xs text-[#2a2118]/60">{t("home.ticket.seat")}</p>
              <p className="mt-1 font-mono">--</p>
            </div>
          </div>
        </div>

        <span className="absolute bottom-5 right-6 flex h-16 w-16 rotate-[-14deg] items-center justify-center rounded-full border-2 border-[#7f1d1d]/50 text-center text-[11px] font-semibold leading-tight text-[#7f1d1d]/70">
          {t("home.ticket.stampLine1")}
          <br />
          {t("home.ticket.stampLine2")}
        </span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { t } = useI18n();
  const [stations, setStations] = useState<Station[] | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(todayIso());
  const [returnDate, setReturnDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiGet<HomeResponse>("/home")
      .then((data) => {
        if (cancelled) return;
        setStations(data.stations);
        setPromotions(data.promotions);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshPromotions = useCallback(() => {
    apiGet<HomeResponse>("/home")
      .then((data) => setPromotions(data.promotions))
      .catch(() => undefined);
  }, []);

  const searchRef = useRef<HTMLDivElement>(null);

  /** Sets one end of the trip from the map; taking the other end's station swaps the two. */
  const chooseEnd = (end: "origin" | "destination", code: string) => {
    if (end === "origin") {
      if (code === destination) setDestination(origin);
      setOrigin(code);
    } else {
      if (code === origin) setOrigin(destination);
      setDestination(code);
    }
    setFormError(null);
    searchRef.current?.scrollIntoView({ block: "center" });
  };

  const swap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const minDate = useMemo(() => todayIso(), []);

  // Build quick-select route suggestions strictly from real loaded stations so every chip is valid.
  // TODO(backend): Replace with a dedicated GET /trips/popular-routes endpoint returning route fares & images.
  const quickRoutes = useMemo(() => {
    if (!stations || stations.length < 2) return [];
    const pairs: Array<{ from: Station; to: Station }> = [];
    for (let i = 0; i < stations.length && pairs.length < 4; i++) {
      const from = stations[i];
      const to = stations[(i + 1) % stations.length];
      if (from.code !== to.code) {
        pairs.push({ from, to });
      }
    }
    return pairs;
  }, [stations]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!origin || !destination) {
      setFormError(t("home.errors.chooseStations"));
      return;
    }
    if (origin === destination) {
      setFormError(t("home.errors.sameStation"));
      return;
    }
    if (!date) {
      setFormError(t("home.errors.chooseDate"));
      return;
    }
    const params = new URLSearchParams({ origin, destination, date, page: "1" });
    if (returnDate) params.set("returnDate", returnDate);
    router.push(`/trips?${params.toString()}`);
  };

  const stationName = (code: string) => stations?.find((s) => s.code === code)?.name ?? null;

  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-16 lg:pt-16">
          <div>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.15] text-foreground sm:text-5xl sm:leading-[1.1]">
              {t("home.hero.title")}
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">
              {t("home.hero.subtitle")}
            </p>
          </div>
          <TicketPreview
            originCode={origin}
            originName={stationName(origin)}
            destinationCode={destination}
            destinationName={stationName(destination)}
            date={date}
          />
        </div>

        <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <div ref={searchRef} className="rounded-2xl border border-border bg-surface shadow-[var(--shadow-search)]">
            <div className="flex items-center gap-1 border-b border-border px-4 sm:px-6">
              <span className="-mb-px border-b-2 border-foreground px-2 py-3 text-sm font-medium text-foreground">
                {t("home.tabs.byRoute")}
              </span>
              <Link
                href="/tickets"
                className="px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {t("home.tabs.flashSale")}
              </Link>
            </div>

            <div className="p-4 sm:p-6">
              {(loadError || formError) && (
                <div className="mb-4 flex flex-col gap-2">
                  <ErrorBanner message={loadError} />
                  <ErrorBanner message={formError} />
                </div>
              )}

              <TripSearchForm
                stations={stations}
                origin={origin}
                destination={destination}
                date={date}
                returnDate={returnDate}
                onReturnDateChange={setReturnDate}
                minDate={minDate}
                onOriginChange={setOrigin}
                onDestinationChange={setDestination}
                onDateChange={setDate}
                onSwap={swap}
                onSubmit={handleSubmit}
                variant="hero"
              />

              {quickRoutes.length > 0 && (
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-sm">
                  <span className="mr-2 text-muted-foreground">{t("home.suggestedRoutes")}</span>
                  {quickRoutes.map(({ from, to }) => (
                    <button
                      key={`${from.code}-${to.code}`}
                      type="button"
                      onClick={() => {
                        setOrigin(from.code);
                        setDestination(to.code);
                        setFormError(null);
                      }}
                      className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-foreground transition-colors hover:bg-surface-hover"
                    >
                      {from.name}
                      <span className="text-muted-foreground">→</span>
                      {to.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {promotions.length > 0 && (
        <section className="mx-auto mt-12 flex w-full max-w-6xl flex-col gap-10 px-4 sm:px-6" aria-label={t("home.promo.label")}>
          {promotions.map((promotion) => (
            <PromotionCard key={`${promotion.id}:${promotionPhase(promotion)}`} promotion={promotion} onChange={refreshPromotions} />
          ))}
        </section>
      )}

      {stations && stations.length > 0 && (
        <section className="mx-auto mt-12 w-full max-w-6xl px-4 sm:px-6">
          <ProvinceMap stations={stations} origin={origin} destination={destination} onChoose={chooseEnd} />
        </section>
      )}

      <section className="mx-auto mt-12 w-full max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((item) => (
            <div key={item.title} className="border-t border-border-strong pt-4">
              <h2 className="text-sm font-medium text-foreground">{t(item.title)}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t(item.description)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 w-full max-w-6xl px-4 sm:px-6">
        <h2 className="text-2xl font-semibold text-foreground">{t("home.steps.title")}</h2>
        <ol className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {BOOKING_GUIDE_STEPS.map((step) => (
            <li key={step.num} className="flex flex-col gap-2 bg-surface p-6">
              <span className="font-mono text-sm tabular-nums text-muted-foreground">{step.num}</span>
              <h3 className="text-sm font-medium text-foreground">{t(step.title)}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{t(step.desc)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
