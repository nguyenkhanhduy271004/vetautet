"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Search, TrainFront } from "lucide-react";
import { apiGet, getErrorMessage } from "@/lib/api-client";
import type { Station, StationsResponse } from "@/types/api";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";

function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function HomePage() {
  const router = useRouter();
  const [stations, setStations] = useState<Station[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  const swap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const minDate = useMemo(() => todayIso(), []);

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
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-primary">
          <TrainFront className="h-6 w-6" />
        </div>
        <h1 className="text-3xl font-bold text-foreground">Đặt vé tàu hỏa dễ dàng</h1>
        <p className="mt-2 text-muted-foreground">
          Tìm và đặt vé tàu khắp Việt Nam chỉ trong vài bước.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <ErrorBanner message={loadError} />
            <ErrorBanner message={formError} />

            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
              <div>
                <Label htmlFor="origin">Ga đi</Label>
                <Select
                  id="origin"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  disabled={!stations}
                  required
                >
                  <option value="">{stations ? "Chọn ga đi" : "Đang tải..."}</option>
                  {stations?.map((s) => (
                    <option key={s.id} value={s.code} disabled={s.code === destination}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={swap}
                  title="Đổi chiều"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>

              <div>
                <Label htmlFor="destination">Ga đến</Label>
                <Select
                  id="destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  disabled={!stations}
                  required
                >
                  <option value="">{stations ? "Chọn ga đến" : "Đang tải..."}</option>
                  {stations?.map((s) => (
                    <option key={s.id} value={s.code} disabled={s.code === origin}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="date">Ngày đi</Label>
                <Input
                  id="date"
                  type="date"
                  min={minDate}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" size="lg" className="w-full">
                  <Search className="h-4 w-4" />
                  Tìm chuyến
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Hoặc{" "}
        <Link href="/tickets" className="font-medium text-primary hover:underline">
          xem vé lẻ flash sale
        </Link>
      </p>
    </div>
  );
}
