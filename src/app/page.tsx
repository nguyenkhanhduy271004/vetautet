"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck2,
  Clock,
  CreditCard,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrainFront,
  Zap,
} from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { Station, StationsResponse, TicketDetail, TicketsResponse } from "@/types/api";
import { formatDate, formatVnd } from "@/lib/format";
import { ErrorBanner } from "@/components/ErrorBanner";
import { TripSearchForm } from "@/components/TripSearchForm";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";

function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Giá vé minh bạch",
    description: "Hiển thị rõ giá niêm yết và ưu đãi Flash Sale, không phụ phí ẩn khi thanh toán.",
  },
  {
    icon: CalendarCheck2,
    title: "Giữ chỗ tức thì",
    description: "Kiểm tra tồn kho trực tiếp theo từng hạng ghế và giữ chỗ ngay khi đặt đơn.",
  },
  {
    icon: CreditCard,
    title: "Thanh toán đa dạng",
    description: "Hỗ trợ VNPay, ví MoMo, thẻ tín dụng và tiền mặt linh hoạt theo nhu cầu.",
  },
  {
    icon: QrCode,
    title: "Vé điện tử tiện lợi",
    description: "Theo dõi tiến trình xử lý đơn và nhận thông tin vé điện tử nhanh chóng.",
  },
];

const BOOKING_GUIDE_STEPS = [
  {
    num: "01",
    title: "Tìm chuyến phù hợp",
    desc: "Chọn ga đi, ga đến và ngày khởi hành. So sánh giá vé theo ngày ngay trên lịch giá.",
  },
  {
    num: "02",
    title: "Chọn hạng chỗ & hành khách",
    desc: "Xem số chỗ còn lại theo từng hạng ghế và nhập thông tin hành khách đi tàu.",
  },
  {
    num: "03",
    title: "Thanh toán an toàn",
    desc: "Chọn VNPay, MoMo, thẻ hoặc tiền mặt và xác nhận thanh toán trực tiếp.",
  },
  {
    num: "04",
    title: "Nhận xác nhận hành trình",
    desc: "Hệ thống tự động cập nhật trạng thái xử lý và phát hành mã vé cho bạn.",
  },
];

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

  return (
    <div className="flex flex-col">
      {/* Hero section inspired by ivivu.com */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-dark via-navy to-[#00559b] pb-24 pt-10 text-white sm:pb-28 sm:pt-14">
        {/* Subtle decorative rail tracks & glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(circle at 80% 20%, rgba(247,147,33,0.45), transparent 45%), radial-gradient(circle at 15% 80%, rgba(56,189,248,0.35), transparent 45%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/95 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Mở bán vé tàu Tết &amp; hành trình xuyên Việt
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
              Đặt vé tàu hỏa trực tuyến —{" "}
              <span className="text-accent">Nhanh chóng, minh bạch</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
              Tra cứu lịch trình theo từng ga, so sánh giá vé theo ngày và giữ chỗ tức thì trên toàn
              tuyến đường sắt Việt Nam.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs font-medium text-white/90 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-accent" />
                Xác nhận giữ chỗ tức thì
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-accent" />
                Hỗ trợ VNPay, MoMo, Thẻ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-accent" />
                Theo dõi đơn hàng trực tiếp
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Floating Search Widget */}
      <section className="relative z-10 mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-search)]">
          {/* Search box tabs */}
          <div className="flex items-center justify-between border-b border-border bg-surface-muted px-4 sm:px-6">
            <div className="flex items-center gap-1">
              <span className="inline-flex items-center gap-2 border-b-2 border-accent px-3 py-3 text-sm font-bold text-primary">
                <TrainFront className="h-4 w-4 text-accent" />
                Tìm vé tàu theo tuyến
              </span>
              <Link
                href="/tickets"
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                <Zap className="h-4 w-4 text-accent" />
                Săn vé Flash Sale
              </Link>
            </div>
            <span className="hidden text-xs text-muted-foreground md:inline">
              Chọn ga đi, ga đến và ngày khởi hành
            </span>
          </div>

          <div className="p-4 sm:p-6">
            <div className="mb-3 flex flex-col gap-2">
              <ErrorBanner message={loadError} />
              <ErrorBanner message={formError} />
            </div>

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
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3.5 text-xs">
                <span className="font-semibold text-muted-foreground">Tuyến gợi ý:</span>
                {quickRoutes.map(({ from, to }) => (
                  <button
                    key={`${from.code}-${to.code}`}
                    type="button"
                    onClick={() => {
                      setOrigin(from.code);
                      setDestination(to.code);
                      setFormError(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-surface-muted px-3 py-1 font-medium text-foreground transition-colors hover:border-primary hover:bg-primary-light hover:text-primary"
                  >
                    <MapPin className="h-3 w-3 text-accent" />
                    {from.name} &rarr; {to.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Trust Pillars */}
      <section className="mx-auto mt-10 w-full max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="border-border/80">
                <CardContent className="flex items-start gap-3.5 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">{item.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Live Flash Sale Tickets Showcase */}
      <section className="mx-auto mt-12 w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent-hover">
              <Zap className="h-3.5 w-3.5" />
              Ưu đãi đang mở bán
            </div>
            <h2 className="mt-1 text-2xl font-bold text-foreground">
              Vé tàu &amp; Flash Sale nổi bật
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Săn vé lẻ ưu đãi số lượng có hạn, cập nhật tồn kho theo thời gian thực.
            </p>
          </div>
          <Link
            href="/tickets"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
          >
            Xem tất cả vé mở bán
            <ArrowRight className="h-4 w-4" />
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
                  className="group flex flex-col rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-card-hover)]"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-light px-2.5 py-1 text-xs font-bold text-primary">
                      <Ticket className="h-3.5 w-3.5" />
                      Vé mở bán
                    </span>
                    {discountPct > 0 ? (
                      <Badge variant="accent">-{discountPct}% Flash Sale</Badge>
                    ) : (
                      <Badge variant="success">Đang mở bán</Badge>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-foreground group-hover:text-primary">
                    {ticket.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {ticket.description}
                  </p>

                  <div className="mt-auto pt-4">
                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Số lượng còn lại</span>
                      <span className="font-semibold text-foreground">
                        {ticket.stockAvailable} / {ticket.stockInitial}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${stockRatio * 100}%` }}
                      />
                    </div>

                    <div className="mt-4 flex items-end justify-between border-t border-border/70 pt-3">
                      <div>
                        {isFlash ? (
                          <div className="flex flex-col">
                            <span className="text-xs text-muted-foreground line-through">
                              {formatVnd(ticket.priceOriginal)}
                            </span>
                            <span className="font-mono text-xl font-bold tabular-nums text-danger">
                              {formatVnd(ticket.priceFlash)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-xl font-bold tabular-nums text-accent-hover">
                            {formatVnd(ticket.priceOriginal)}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white transition-colors group-hover:bg-accent-hover">
                        Đặt ngay
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    {ticket.saleEndTime && (
                      <p className="mt-2.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        Kết thúc: {formatDate(ticket.saleEndTime)}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed bg-surface">
            <CardContent className="flex flex-col items-center justify-between gap-4 p-6 sm:flex-row">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-light text-accent-hover">
                  <Zap className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-bold text-foreground">Săn vé tàu lẻ &amp; đợt Flash Sale</h3>
                  <p className="text-sm text-muted-foreground">
                    Khám phá danh sách vé lẻ đang mở bán trực tiếp hoặc tìm theo tuyến ở trên.
                  </p>
                </div>
              </div>
              <Link
                href="/tickets"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Xem danh sách vé
                <ArrowRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>
        )}
      </section>

      {/* 4-Step Booking Guide */}
      <section className="mx-auto mt-12 w-full max-w-6xl px-4 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                Đặt vé tàu chỉ với 4 bước đơn giản
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Quy trình rõ ràng từ lúc tìm kiếm đến khi xác nhận vé hoàn tất.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BOOKING_GUIDE_STEPS.map((step) => (
              <div
                key={step.num}
                className="flex flex-col gap-2 rounded-xl border border-border/80 bg-surface-muted p-4"
              >
                <span className="font-mono text-xs font-bold text-accent-hover">
                  BƯỚC {step.num}
                </span>
                <h3 className="text-sm font-bold text-foreground">{step.title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
