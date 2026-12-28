import { useState } from "react";
import { useI18n } from "@/context/i18n";
import { api, errorMessage } from "@/lib/api";
import { openTickets } from "@/lib/fares";
import { formatVnd } from "@/lib/format";
import type { CancellationResponse, OrderDetail } from "@/lib/types";
import { TicketPicker } from "./TicketPicker";
import { Banner, Button, Card, confirmAction, Line, Row, Text } from "./ui";

/** Shows the fee and the refund first, then returns the tickets for exactly the refund that was shown. */
export function ReturnTickets({ order, onReturned }: { order: OrderDetail; onReturned: () => Promise<void> }) {
  const { t } = useI18n();
  const tickets = openTickets(order);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [quote, setQuote] = useState<CancellationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/orders/${encodeURIComponent(order.orderNumber)}`;

  const run = async (request: () => Promise<CancellationResponse>, onAccepted: (r: CancellationResponse) => unknown) => {
    setBusy(true);
    setError(null);
    try {
      const r = await request();
      if (r.accepted) await onAccepted(r);
      else {
        setQuote(null);
        setError(r.message);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const choose = (positions: number[]) => {
    setSelected(positions);
    setQuote(null);
    setError(null);
    if (positions.length) void run(() => api.get<CancellationResponse>(`${path}/cancellation?tickets=${positions.join(",")}`), setQuote);
  };

  const confirm = (q: CancellationResponse) =>
    confirmAction(
      t("return.title", { n: selected.length }),
      t("return.message", { percent: q.feePercent, fee: formatVnd(q.feeAmount), refund: formatVnd(q.refundAmount) }),
      t("return.start"),
      () =>
        void run(
          () => api.post<CancellationResponse>(`${path}/cancel`, { expectedRefund: q.refundAmount, tickets: selected }),
          async () => {
            await onReturned();
            setOpen(false);
          },
        ),
    );

  if (!tickets.length) return null;
  if (!open)
    return (
      <Button
        kind="secondary"
        title={t("return.start")}
        onPress={() => {
          setOpen(true);
          choose(tickets.map((x) => x.position));
        }}
      />
    );
  return (
    <Card>
      <Text v="bodyStrong">{t("return.start")}</Text>
      <TicketPicker tickets={tickets} selected={selected} onChange={choose} disabled={busy} />
      {error ? <Banner message={error} /> : null}
      {quote ? (
        <>
          <Line k={t("return.fee", { percent: quote.feePercent })} v={formatVnd(quote.feeAmount)} />
          <Line k={t("return.refund")} v={formatVnd(quote.refundAmount)} strong />
        </>
      ) : null}
      <Row gap={10}>
        <Button small kind="secondary" title={t("common.cancel")} style={{ flex: 1 }} disabled={busy} onPress={() => setOpen(false)} />
        <Button small kind="danger" title={t("return.start")} style={{ flex: 1 }} loading={busy} disabled={!quote} onPress={() => quote && confirm(quote)} />
      </Row>
    </Card>
  );
}
