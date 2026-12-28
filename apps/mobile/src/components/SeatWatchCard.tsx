import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/context/auth";
import { useI18n } from "@/context/i18n";
import { api, errorMessage } from "@/lib/api";
import { seatClassName } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { SeatWatch, TripSearchResult } from "@/lib/types";
import { Banner, Button, Card, Row, Stepper, Text } from "./ui";

/** Same as WatchSeatsDto in the gateway. */
const MAX_SEATS = 5;

/** For the sold-out classes of a trip: an email as soon as seats free up. Nothing when all classes have seats. */
export function SeatWatchCard({ trip }: { trip: TripSearchResult }) {
  const { t } = useI18n();
  const { status } = useAuth();
  const [watched, setWatched] = useState<number[] | null>(null);
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const soldOut = trip.seatClasses.filter((sc) => sc.stockAvailable <= 0);
  const signedIn = status === "authenticated";
  const load = soldOut.length > 0 && signedIn;

  useEffect(() => {
    if (!load) return;
    let cancelled = false;
    api
      .get<SeatWatch[]>("/users/me/seat-watches")
      .then((list) => !cancelled && setWatched(list.map((w) => Number(w.ticketItemId))))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (!soldOut.length) return null;

  const toggle = async (id: number) => {
    if (!signedIn) return router.push({ pathname: "/login", params: { returnTo: `/trips/${trip.tripId}` } });
    const on = watched?.includes(id);
    setBusy(true);
    setError(null);
    try {
      if (on) await api.delete(`/users/me/seat-watches/${id}`);
      else await api.post("/users/me/seat-watches", { tripId: Number(trip.tripId), ticketItemId: id, quantity: seats });
      setWatched((list) => (on ? (list ?? []).filter((x) => x !== id) : [...(list ?? []), id]));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Text v="bodyStrong">{t("watch.title")}</Text>
        <Text v="small" color={colors.text2}>
          {t("watch.hint")}
        </Text>
      </View>
      <Row>
        <Text v="small" style={{ flex: 1 }}>
          {t("watch.seats")}
        </Text>
        <Stepper value={seats} max={MAX_SEATS} onChange={setSeats} />
      </Row>
      {error ? <Banner message={error} /> : null}
      {soldOut.map((sc) => {
        const id = Number(sc.ticketItemId);
        return (
          <Row key={id}>
            <Text v="smallStrong" style={{ flex: 1 }}>
              {seatClassName(sc.seatClass)}
            </Text>
            <Button
              small
              kind="secondary"
              title={t(watched?.includes(id) ? "watch.stop" : "watch.start")}
              disabled={busy || (signedIn && !watched)}
              onPress={() => void toggle(id)}
            />
          </Row>
        );
      })}
    </Card>
  );
}
