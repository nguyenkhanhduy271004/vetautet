import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderDetail } from "@/types/api";

const apiGet = vi.fn();
const apiPost = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  getErrorMessage: () => "error",
}));
vi.mock("@/i18n/i18n-provider", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/i18n/use-format", () => ({ useFormat: () => ({ formatVnd: (value: string) => `${value} VND` }) }));

const { ReturnTickets } = await import("./ReturnTickets");
const order = {
  orderNumber: "ORD1",
  passengers: [{ passengerName: "An" }, { passengerName: "Binh", returnedAt: "2026-12-01" }, { passengerName: "Chi" }],
} as OrderDetail;
const quote = { accepted: true, failureCode: "", message: "", feePercent: 10, feeAmount: "100000", refundAmount: "900000" };

describe("ReturnTickets", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("returns the order only after showing the refund, for exactly that refund", async () => {
    apiGet.mockResolvedValue(quote);
    apiPost.mockResolvedValue(quote);
    const onReturned = vi.fn().mockResolvedValue(undefined);
    render(<ReturnTickets order={order} onReturned={onReturned} />);

    fireEvent.click(screen.getByText("checkout.returnTicket.start"));
    await screen.findByText("900000 VND");
    expect(apiPost).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("checkout.returnTicket.confirm"));
    await waitFor(() => expect(onReturned).toHaveBeenCalled());
    expect(apiPost).toHaveBeenCalledWith("/orders/ORD1/cancel", { expectedRefund: "900000", tickets: [1, 3] });
  });

  it("asks for a new quote when only some tickets are returned", async () => {
    apiGet.mockResolvedValue(quote);
    apiPost.mockResolvedValue(quote);
    render(<ReturnTickets order={order} onReturned={vi.fn()} />);
    fireEvent.click(screen.getByText("checkout.returnTicket.start"));
    await screen.findByText("900000 VND");
    expect(screen.queryByText("Binh")).toBeNull();

    apiGet.mockResolvedValue({ ...quote, refundAmount: "450000" });
    fireEvent.click(screen.getByLabelText(/An/));
    await screen.findByText("450000 VND");
    expect(apiGet).toHaveBeenLastCalledWith("/orders/ORD1/cancellation?tickets=3");
    fireEvent.click(screen.getByText("checkout.returnTicket.confirm"));
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith("/orders/ORD1/cancel", { expectedRefund: "450000", tickets: [3] }));
  });

  it("says why an order cannot be returned", async () => {
    apiGet.mockResolvedValue({ ...quote, accepted: false, message: "too late" });
    render(<ReturnTickets order={order} onReturned={vi.fn()} />);
    fireEvent.click(screen.getByText("checkout.returnTicket.start"));
    await screen.findByText("too late");
    expect(screen.getByText("checkout.returnTicket.confirm").closest("button")!.disabled).toBe(true);
  });
});
