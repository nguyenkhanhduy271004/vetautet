"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { Station, StationsResponse, TicketDetail, TicketsResponse } from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { TripSearchForm } from "@/components/TripSearchForm";

function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const TRUST_PILLARS = [
  {
    title: "Giá vé minh bạch",
    description: "Giá niêm yết và giá Flash Sale hiển thị rõ, không phụ phí ẩn khi thanh toán",
  },
  {
    title: "Giữ chỗ ngay khi đặt",
    description: "Kiểm tra số chỗ còn lại theo từng hạng ghế và giữ chỗ ngay khi tạo đơn",
  },
  {
    title: "VNPay, MoMo, thẻ hoặc tiền mặt",
    description: "Chọn cách thanh toán phù hợp, xác nhận trực tiếp trên trang",
  },
  {
    title: "Theo dõi đơn đến khi có vé",
    description: "Trạng thái đơn cập nhật tự động cho đến khi vé được phát hành",
  },
];

const BOOKING_GUIDE_STEPS = [
  {
    num: "01",
    title: "Tìm chuyến",
    desc: "Chọn ga đi, ga đến và ngày khởi hành, so sánh giá vé theo ngày",
  },
  {
    num: "02",
    title: "Chọn hạng chỗ và hành khách",
    desc: "Xem số chỗ còn lại theo từng hạng ghế, nhập thông tin người đi tàu",
  },
  {
    num: "03",
    title: "Thanh toán",
    desc: "VNPay, MoMo, thẻ hoặc tiền mặt, xác nhận ngay trên trang",
  },
  {
    num: "04",
    title: "Nhận vé",
    desc: "Đơn tự cập nhật trạng thái và phát hành mã vé cho bạn",
  },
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
  return (
    <div className="relative mx-auto w-full max-w-[420px] rotate-[-2deg]" aria-hidden="true">
      <div className="relative overflow-hidden rounded-2xl bg-[#fbf7ef] text-[#2a2118] shadow-[0_1px_2px_rgba(42,33,24,0.08),0_24px_48px_-16px_rgba(42,33,24,0.28)] ring-1 ring-[#2a2118]/10">
        <div className="flex items-center justify-between bg-[#7f1d1d] px-6 py-3 text-[#fbf7ef]">
          <span className="text-sm font-medium">Vé hành khách</span>
          <span className="font-mono text-xs text-[#fbf7ef]/70">vetautet.vn</span>
        </div>

        <div className="px-6 pb-6 pt-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
            <div className="min-w-0">
              <p className="text-xs text-[#2a2118]/60">Ga đi</p>
              <p className="mt-1 font-mono text-3xl font-medium tabular-nums">
                {originCode || "---"}
              </p>
              <p className="mt-1 truncate text-sm">{originName ?? "Chọn ga đi"}</p>
            </div>
            <div className="mb-8 flex w-16 items-center">
              <span className="h-2 w-2 rounded-full border border-[#2a2118]/60" />
              <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,#2a2118_0_4px,transparent_4px_8px)] opacity-40" />
              <span className="h-2 w-2 rounded-full bg-[#7f1d1d]" />
            </div>
            <div className="min-w-0 text-right">
              <p className="text-xs text-[#2a2118]/60">Ga đến</p>
              <p className="mt-1 font-mono text-3xl font-medium tabular-nums">
                {destinationCode || "---"}
              </p>
              <p className="mt-1 truncate text-sm">{destinationName ?? "Chọn ga đến"}</p>
            </div>
          </div>

          <div className="relative my-5">
            <span className="absolute -left-9 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-surface" />
            <span className="absolute -right-9 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-surface" />
            <div className="border-t border-dashed border-[#2a2118]/25" />
          </div>

          <div className="grid max-w-[75%] grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#2a2118]/60">Ngày đi</p>
              <p className="mt-1 font-mono tabular-nums">{formatTicketDate(date)}</p>
            </div>
            <div>
              <p className="text-xs text-[#2a2118]/60">Toa</p>
              <p className="mt-1 font-mono">--</p>
            </div>
            <div>
              <p className="text-xs text-[#2a2118]/60">Chỗ</p>
              <p className="mt-1 font-mono">--</p>
            </div>
          </div>
        </div>

        <span className="absolute bottom-5 right-6 flex h-16 w-16 rotate-[-14deg] items-center justify-center rounded-full border-2 border-[#7f1d1d]/50 text-center text-[11px] font-semibold leading-tight text-[#7f1d1d]/70">
          Vé
          <br />
          Tết
        </span>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [stations, setStations] = useState<Station[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [featuredTickets, setFeaturedTickets] = useState<TicketDetail[] | null>(null);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(todayIso());
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiGet<StationsResponse>("/stations")
      .then((data) => {
        if (!cancelled) setStations(data.stations ?? []);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err));
      });

    apiGet<TicketsResponse>("/tickets")
      .then((data) => {
        if (!cancelled) {
          const active = (data.tickets ?? []).filter((t) => t.status !== 0 && t.stockAvailable > 0);
          setFeaturedTickets(active.slice(0, 3));
        }
      })
      .catch(() => {
        if (!cancelled) setFeaturedTickets([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
      setFormError("Vui lòng chọn ga đi và ga đến.");
      return;
    }
    if (origin === destination) {
      setFormError("Ga đi và ga đến không được trùng nhau.");
      return;
    }
    if (!date) {
      setFormError("Vui lòng chọn ngày đi.");
      return;
    }
    const params = new URLSearchParams({ origin, destination, date, page: "1" });
    router.push(`/trips?${params.toString()}`);
  };

  const stationName = (code: string) => stations?.find((s) => s.code === code)?.name ?? null;

  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-16 lg:pt-16">
          <div>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.15] text-foreground sm:text-5xl sm:leading-[1.1]">
              Vé tàu Tết và vé tàu hỏa trên toàn tuyến Bắc – Nam
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">
              Tra lịch trình theo từng ga, so sánh giá vé theo ngày và giữ chỗ ngay khi đặt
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
          <div className="rounded-2xl border border-border bg-surface shadow-[var(--shadow-search)]">
            <div className="flex items-center gap-1 border-b border-border px-4 sm:px-6">
              <span className="-mb-px border-b-2 border-foreground px-2 py-3 text-sm font-medium text-foreground">
                Tìm theo tuyến
              </span>
              <Link
                href="/tickets"
                className="px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Vé Flash Sale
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
                  <span className="mr-2 text-muted-foreground">Tuyến gợi ý</span>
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

      <section className="mx-auto mt-12 w-full max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((item) => (
            <div key={item.title} className="border-t border-border-strong pt-4">
              <h2 className="text-sm font-medium text-foreground">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-foreground">Vé đang mở bán</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Vé lẻ số lượng có hạn, số chỗ cập nhật theo thời gian thực
            </p>
          </div>
          <Link
            href="/tickets"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground transition-colors hover:text-muted-foreground"
          >
            Xem tất cả
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>

        {featuredTickets && featuredTickets.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {featuredTickets.map((ticket) => {
              const isFlash =
                ticket.priceFlash > 0 && ticket.priceFlash !== ticket.priceOriginal;
              const discountPct =
                isFlash && ticket.priceOriginal > 0
                  ? Math.round((1 - ticket.priceFlash / ticket.priceOriginal) * 100)
                  : 0;
              const stockRatio =
                ticket.stockInitial > 0
                  ? Math.max(0, Math.min(1, ticket.stockAvailable / ticket.stockInitial))
                  : 0;

              return (
                <Link
                  key={ticket.id}
                  href={`/tickets/${ticket.id}`}
                  className="group flex flex-col rounded-xl border border-border bg-surface p-6 transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-medium text-foreground">{ticket.name}</h3>
                    {discountPct > 0 && (
                      <span className="shrink-0 font-mono text-sm tabular-nums text-accent">
                        -{discountPct}%
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {ticket.description}
                  </p>

                  <div className="mt-auto pt-6">
                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Còn lại</span>
                      <span className="font-mono tabular-nums text-foreground">
                        {ticket.stockAvailable} / {ticket.stockInitial}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-hover">
                      <div
                        className="h-full rounded-full bg-foreground/70"
                        style={{ width: `${stockRatio * 100}%` }}
                      />
                    </div>

                    <div className="mt-6 flex items-end justify-between border-t border-border pt-4">
                      <div className="flex flex-col">
                        {isFlash && (
                          <span className="text-xs tabular-nums text-muted-foreground line-through">
                            {formatVnd(ticket.priceOriginal)}
                          </span>
                        )}
                        <span className="text-xl font-medium tabular-nums text-foreground">
                          {formatVnd(isFlash ? ticket.priceFlash : ticket.priceOriginal)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
                        Đặt vé
                        <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                    </div>
                    {ticket.saleEndTime && (
                      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Kết thúc {formatDate(ticket.saleEndTime)}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-border-strong p-6 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-medium text-foreground">Chưa có vé lẻ để hiển thị ở đây</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Xem danh sách vé đang mở bán hoặc tìm theo tuyến ở trên
              </p>
            </div>
            <Link
              href="/tickets"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border-strong px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover"
            >
              Xem danh sách vé
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
        )}
      </section>

      <section className="mx-auto mt-16 w-full max-w-6xl px-4 sm:px-6">
        <h2 className="text-2xl font-semibold text-foreground">Đặt vé trong 4 bước</h2>
        <ol className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {BOOKING_GUIDE_STEPS.map((step) => (
            <li key={step.num} className="flex flex-col gap-2 bg-surface p-6">
              <span className="font-mono text-sm tabular-nums text-muted-foreground">{step.num}</span>
              <h3 className="text-sm font-medium text-foreground">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
