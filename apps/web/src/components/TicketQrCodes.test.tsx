import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PassengerDetail } from "@/types/api";

vi.mock("@/i18n/i18n-provider", () => ({
  useI18n: () => ({ t: (key: string, values?: { name?: string }) => (values?.name ? `${key} ${values.name}` : key) }),
}));
vi.mock("@/i18n/use-format", () => ({ useFormat: () => ({ formatDate: (value: string) => value }) }));

const { TicketQrCodes } = await import("./TicketQrCodes");
const passenger = (passengerName: string, ticketCode?: string) => ({ passengerName, ticketCode }) as PassengerDetail;

describe("TicketQrCodes", () => {
  afterEach(cleanup);

  it("shows a different code for each passenger", () => {
    const { container } = render(<TicketQrCodes passengers={[passenger("An", "VT1.O.1.x"), passenger("Bình", "VT1.O.2.y")]} />);
    screen.getByTitle("checkout.ticketQr.alt An");
    screen.getByTitle("checkout.ticketQr.alt Bình");
    const [first, second] = Array.from(container.querySelectorAll("svg"), (svg) => svg.innerHTML.replace(/<title>.*<\/title>/, ""));
    expect(first).not.toBe(second);
  });

  it("shows nothing when the order has no codes", () => {
    const { container } = render(<TicketQrCodes passengers={[passenger("An")]} />);
    expect(container.innerHTML).toBe("");
  });
});
