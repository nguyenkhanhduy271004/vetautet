"use client";

import { useI18n } from "@/i18n/i18n-provider";
import type { openTickets } from "@/lib/fares";

/** Which tickets of an order to return or exchange. Nothing to choose with a single one. */
export function TicketPicker({
  tickets,
  selected,
  onChange,
  disabled,
}: {
  tickets: ReturnType<typeof openTickets>;
  /** Positions within the order. */
  selected: number[];
  onChange: (positions: number[]) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  if (tickets.length < 2) return null;
  return (
    <fieldset className="flex flex-col gap-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-foreground">{t("checkout.chooseTickets")}</legend>
      {tickets.map(({ position, ticket }) => (
        <label
          key={position}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-hover"
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={selected.includes(position)}
            onChange={(e) =>
              onChange(e.target.checked ? [...selected, position].sort((a, b) => a - b) : selected.filter((p) => p !== position))
            }
          />
          <span className="min-w-0 flex-1 truncate text-foreground">{ticket.passengerName}</span>
          <span className="text-muted-foreground">{ticket.seatNumber}</span>
        </label>
      ))}
    </fieldset>
  );
}
