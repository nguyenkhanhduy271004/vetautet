"use client";

import { useState } from "react";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import { openTickets } from "@/lib/fares";
import type { CancellationResponse, OrderDetail } from "@/types/api";
import { useFormat } from "@/i18n/use-format";
import { useI18n } from "@/i18n/i18n-provider";
import { ErrorBanner } from "@/components/ErrorBanner";
import { TicketPicker } from "@/components/TicketPicker";
import { Button } from "@/components/ui/Button";

/** Shows the fee and the refund first; returning sends back exactly the refund the customer saw. */
export function ReturnTickets({ order, onReturned }: { order: OrderDetail; onReturned: () => Promise<void> }) {
  const { t } = useI18n();
  const { formatVnd } = useFormat();
  const tickets = openTickets(order);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [quote, setQuote] = useState<CancellationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (request: () => Promise<CancellationResponse>, onAccepted: (result: CancellationResponse) => unknown) => {
    setBusy(true);
    setError(null);
    try {
      const result = await request();
      if (result.accepted) {
        await onAccepted(result);
      } else {
        setQuote(null);
        setError(result.message);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const choose = (positions: number[]) => {
    setSelected(positions);
    setQuote(null);
    setError(null);
    if (positions.length > 0) {
      void run(() => apiGet(`/orders/${order.orderNumber}/cancellation?tickets=${positions.join(",")}`), setQuote);
    }
  };
  const start = () => {
    setOpen(true);
    choose(tickets.map(({ position }) => position));
  };
  const confirm = (expectedRefund: string) =>
    run(
      () => apiPost(`/orders/${order.orderNumber}/cancel`, { expectedRefund, tickets: selected }),
      async () => {
        await onReturned();
        setOpen(false);
      },
    );

  if (tickets.length === 0) return null;
  if (!open) {
    return (
      <Button type="button" variant="outline" className="w-full" onClick={start}>
        {t("checkout.returnTicket.start")}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-4 text-sm">
      <TicketPicker tickets={tickets} selected={selected} onChange={choose} disabled={busy} />
      <ErrorBanner message={error} />
      {quote && (
        <>
          <p className="font-semibold text-foreground">{t("checkout.returnTicket.title", { count: selected.length })}</p>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("checkout.returnTicket.fee", { percent: quote.feePercent })}</span>
            <span className="tabular-nums">{formatVnd(quote.feeAmount)}</span>
          </div>
          <div className="flex justify-between font-semibold text-foreground">
            <span>{t("checkout.returnTicket.refund")}</span>
            <span className="tabular-nums">{formatVnd(quote.refundAmount)}</span>
          </div>
          <p className="text-xs text-muted-foreground">{t("checkout.returnTicket.warning")}</p>
        </>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => setOpen(false)}>
          {t("checkout.returnTicket.keep")}
        </Button>
        <Button
          type="button"
          variant="danger"
          className="flex-1"
          loading={busy}
          disabled={!quote}
          onClick={() => quote && confirm(quote.refundAmount)}
        >
          {t("checkout.returnTicket.confirm")}
        </Button>
      </div>
    </div>
  );
}
