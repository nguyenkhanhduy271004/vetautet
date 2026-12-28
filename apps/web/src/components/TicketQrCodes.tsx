"use client";

import { QRCodeSVG } from "qrcode.react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import type { PassengerDetail } from "@/types/api";

/** The code each passenger shows at the gate: the same one as in the ticket email. Nothing without codes. */
export function TicketQrCodes({ passengers }: { passengers: PassengerDetail[] }) {
  const { t } = useI18n();
  const { formatDate } = useFormat();
  const tickets = passengers.filter((p) => p.ticketCode);
  if (tickets.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("checkout.ticketQr.title")}</CardTitle>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("checkout.ticketQr.hint")}</p>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {tickets.map((p) => (
            <li key={p.ticketCode} className="flex flex-col items-center gap-5 p-5 sm:flex-row">
              {/* White in dark mode too: scanners need dark on light with a clear margin. */}
              <div className="shrink-0 overflow-hidden rounded-lg border border-border bg-white">
                <QRCodeSVG
                  value={p.ticketCode!}
                  size={200}
                  level="M"
                  marginSize={4}
                  title={t("checkout.ticketQr.alt", { name: p.passengerName })}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1 text-center text-sm sm:text-left">
                <p className="text-base font-semibold text-foreground">{p.passengerName}</p>
                <p className="font-medium text-foreground">
                  {[p.seatClass, p.seatNumber].filter(Boolean).join(" ") || "—"}
                </p>
                {p.departureStation && p.arrivalStation && (
                  <p className="text-muted-foreground">
                    {p.departureStation} → {p.arrivalStation}
                  </p>
                )}
                {p.departureTime && <p className="text-muted-foreground">{formatDate(p.departureTime)}</p>}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
