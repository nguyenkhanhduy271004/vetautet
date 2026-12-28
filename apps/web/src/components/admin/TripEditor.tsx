"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useApi } from "@/hooks/use-api";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { apiPost, apiPut, getErrorMessage } from "@/lib/api-client";
import { toVietnamLocal } from "@/lib/promotion";
import type { AdminTrip, StationsResponse } from "@/types/api";

const HOUR = 3600_000;
/** Same limits as SaveTripDto in the gateway. */
const MAX_CLASSES = 6;
const MAX_SEATS = 200;
const MAX_DAYS = 60;

interface ClassDraft {
  /** Tells the rows apart while editing. */
  key: number;
  ticketItemId: number;
  seatClass: string;
  seatsTotal: string;
  seatsHeld: number;
  priceOriginal: string;
  price: string;
}

let nextKey = 0;
const newClass = (seatClass = "", price = ""): ClassDraft => ({
  key: nextKey++,
  ticketItemId: 0,
  seatClass,
  seatsTotal: "40",
  seatsHeld: 0,
  priceOriginal: price,
  price,
});

function draftOf(trip: AdminTrip | null) {
  if (!trip) {
    const tomorrow = toVietnamLocal(Date.now() + 24 * HOUR).slice(0, 10);
    return {
      originCode: "",
      destinationCode: "",
      trainName: "",
      departureTime: `${tomorrow}T08:00`,
      arrivalTime: `${tomorrow}T20:00`,
      days: "1",
      // The class names the catalog and the seat map already know.
      classes: [newClass("Ghế ngồi mềm", "500000"), newClass("Giường nằm khoang 4", "900000")],
    };
  }
  return {
    originCode: trip.originCode,
    destinationCode: trip.destinationCode,
    trainName: trip.trainName,
    departureTime: trip.departureTime.slice(0, 16),
    arrivalTime: trip.arrivalTime.slice(0, 16),
    days: "1",
    classes: trip.seatClasses.map((c) => ({
      key: nextKey++,
      ticketItemId: c.ticketItemId,
      seatClass: c.seatClass,
      seatsTotal: String(c.seatsTotal),
      seatsHeld: c.seatsHeld,
      priceOriginal: String(c.priceOriginal),
      price: String(c.price),
    })),
  };
}

export function TripEditor({ trip: initial }: { trip: AdminTrip | null }) {
  const router = useRouter();
  const { t } = useI18n();
  const stations = useApi<StationsResponse>("/stations");
  const [trip, setTrip] = useState(initial);
  const [draft, setDraft] = useState(() => draftOf(initial));
  const [busy, setBusy] = useState<"save" | "cancel" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const held = trip?.seatClasses.reduce((sum, c) => sum + c.seatsHeld, 0) ?? 0;
  const closed = trip?.cancelled ?? false;
  const fixed = closed || held > 0;
  const set = (change: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...change }));
    setNotice(null);
  };
  const setClass = (key: number, change: Partial<ClassDraft>) =>
    set({ classes: draft.classes.map((c) => (c.key === key ? { ...c, ...change } : c)) });

  const run = async (action: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(action);
    setFailure(null);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      setFailure(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    const wrong: MessageKey | null =
      draft.originCode === draft.destinationCode
        ? "admin.trips.sameStation"
        : draft.arrivalTime <= draft.departureTime
          ? "admin.trips.badTimes"
          : draft.classes.some((c) => Number(c.price) > Number(c.priceOriginal))
            ? "admin.trips.badPrice"
            : null;
    if (wrong) return setFailure(t(wrong));
    void run("save", async () => {
      const body = {
        originCode: draft.originCode,
        destinationCode: draft.destinationCode,
        trainName: draft.trainName.trim(),
        departureTime: draft.departureTime,
        arrivalTime: draft.arrivalTime,
        ...(trip ? {} : { days: Number(draft.days) }),
        seatClasses: draft.classes.map((c) => ({
          ticketItemId: c.ticketItemId,
          seatClass: c.seatClass.trim(),
          seatsTotal: Number(c.seatsTotal),
          priceOriginal: Number(c.priceOriginal),
          price: Number(c.price),
        })),
      };
      const saved = trip
        ? await apiPut<AdminTrip>(`/admin/trips/${trip.id}`, body)
        : await apiPost<AdminTrip>("/admin/trips", body);
      setTrip(saved);
      setDraft(draftOf(saved));
      setNotice(trip ? "admin.trips.saved" : "admin.trips.created");
      if (!trip) window.history.replaceState(null, "", `/admin/trips/${saved.id}`);
    });
  };

  const cancelTrip = () => {
    if (!trip || !window.confirm(t("admin.trips.cancelConfirm", { train: trip.trainName, held }))) return;
    void run("cancel", async () => {
      setTrip(await apiPost<AdminTrip>(`/admin/trips/${trip.id}/cancel`));
      router.refresh();
    });
  };

  const stationField = (field: "originCode" | "destinationCode", label: MessageKey) => (
    <Field id={`trip-${field}`} label={t(label)} required>
      <Select id={`trip-${field}`} required disabled={fixed} value={draft[field]} onChange={(e) => set({ [field]: e.target.value })}>
        <option value="">{t("common.validation.select")}</option>
        {stations.data?.stations.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name} ({s.code})
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/admin/trips" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        {t("admin.trips.title")}
      </Link>
      <h1 className="mb-6 flex flex-wrap items-center gap-3 text-2xl font-semibold text-foreground">
        {trip ? `${trip.trainName}: ${trip.originName} → ${trip.destinationName}` : t("admin.trips.create")}
        {closed && <Badge variant="danger">{t("admin.trips.cancelled")}</Badge>}
      </h1>

      <Form onSubmit={save} className="flex flex-col gap-5">
        <Card className="flex flex-col gap-5 p-5">
          {held > 0 && !closed && <p className="text-sm text-muted-foreground">{t("admin.trips.locked")}</p>}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stationField("originCode", "admin.trips.origin")}
            {stationField("destinationCode", "admin.trips.destination")}
            <Field id="trip-train" label={t("admin.trips.train")} required>
              <Input
                id="trip-train"
                required
                maxLength={20}
                disabled={fixed}
                placeholder="SE1"
                value={draft.trainName}
                onChange={(e) => set({ trainName: e.target.value })}
              />
            </Field>
            <Field id="trip-departure" label={`${t("admin.trips.departure")} (${t("admin.trips.timezone")})`} required>
              <Input
                id="trip-departure"
                type="datetime-local"
                required
                disabled={fixed}
                value={draft.departureTime}
                onChange={(e) => set({ departureTime: e.target.value })}
              />
            </Field>
            <Field id="trip-arrival" label={`${t("admin.trips.arrival")} (${t("admin.trips.timezone")})`} required>
              <Input
                id="trip-arrival"
                type="datetime-local"
                required
                disabled={fixed}
                value={draft.arrivalTime}
                onChange={(e) => set({ arrivalTime: e.target.value })}
              />
            </Field>
            {!trip && (
              <Field id="trip-days" label={t("admin.trips.days")} required>
                <Input
                  id="trip-days"
                  type="number"
                  required
                  min={1}
                  max={MAX_DAYS}
                  value={draft.days}
                  onChange={(e) => set({ days: e.target.value })}
                />
                <p className="mt-1.5 text-xs text-muted-foreground">{t("admin.trips.daysHint")}</p>
              </Field>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <div>
            <h2 className="text-base font-semibold text-foreground">{t("admin.trips.classes")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("admin.trips.classesHint")} {trip && t("admin.trips.fixedSeats")}
            </p>
          </div>
          {draft.classes.map((c) => {
            const id = `trip-class-${c.key}`;
            const existing = c.ticketItemId > 0;
            return (
              <div key={c.key} className="grid grid-cols-1 items-start gap-3 border-t border-border pt-4 sm:grid-cols-[1.5fr_0.7fr_1fr_1fr_2.5rem]">
                <Field id={`${id}-name`} label={t("admin.trips.seatClass")} required>
                  <Input
                    id={`${id}-name`}
                    required
                    maxLength={20}
                    disabled={existing || closed}
                    value={c.seatClass}
                    onChange={(e) => setClass(c.key, { seatClass: e.target.value })}
                  />
                </Field>
                <Field id={`${id}-seats`} label={t("admin.trips.seatsTotal")} required>
                  <Input
                    id={`${id}-seats`}
                    type="number"
                    required
                    min={1}
                    max={MAX_SEATS}
                    disabled={existing || closed}
                    value={c.seatsTotal}
                    onChange={(e) => setClass(c.key, { seatsTotal: e.target.value })}
                  />
                  {existing && <p className="mt-1.5 text-xs text-muted-foreground">{t("admin.trips.held", { held: c.seatsHeld })}</p>}
                </Field>
                {(["priceOriginal", "price"] as const).map((field) => (
                  <Field key={field} id={`${id}-${field}`} label={t(field === "price" ? "admin.trips.priceSale" : "admin.trips.priceOriginal")} required>
                    <Input
                      id={`${id}-${field}`}
                      type="number"
                      required
                      min={1000}
                      step={1000}
                      disabled={closed}
                      value={c[field]}
                      onChange={(e) => setClass(c.key, { [field]: e.target.value })}
                    />
                  </Field>
                ))}
                {!existing && draft.classes.length > 1 && (
                  <button
                    type="button"
                    aria-label={t("admin.trips.removeClass", { name: c.seatClass })}
                    onClick={() => set({ classes: draft.classes.filter((other) => other.key !== c.key) })}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-hover hover:text-foreground sm:mt-7"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
          {!trip && draft.classes.length < MAX_CLASSES && (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => set({ classes: [...draft.classes, newClass()] })}>
              <Plus className="h-4 w-4" />
              {t("admin.trips.addClass")}
            </Button>
          )}
        </Card>

        <ErrorBanner message={failure} />
        <SuccessBanner message={notice && t(notice)} />
        {closed ? (
          <p className="text-sm text-muted-foreground">{t("admin.trips.cancelledNotice")}</p>
        ) : (
          <Button type="submit" className="self-start" loading={busy === "save"} disabled={busy !== null}>
            {t(trip ? "admin.trips.save" : "admin.trips.create")}
          </Button>
        )}
      </Form>

      {trip && !closed && (
        <section className="mt-10 flex flex-col items-start gap-3 border-t border-border pt-6">
          <div>
            <h2 className="text-base font-semibold text-foreground">{t("admin.trips.cancelTitle")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("admin.trips.cancelHint")}</p>
          </div>
          <Button type="button" variant="danger" loading={busy === "cancel"} disabled={busy !== null} onClick={cancelTrip}>
            {t("admin.trips.cancel")}
          </Button>
        </section>
      )}
    </div>
  );
}
