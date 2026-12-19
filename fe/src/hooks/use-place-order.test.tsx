import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PassengerInput } from "@/types/api";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const seatState = {
  selectedSeats: ["A1", "A2"],
  effectiveAutoAssign: false,
  isSeatsReady: true,
  seatValidationMessage: null as string | null,
  clampToQuantity: vi.fn(),
  refreshSeats: vi.fn(),
};
vi.mock("@/components/SeatMap", () => ({ useSeatSelection: () => seatState }));

const apiPost = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiPost: (...args: unknown[]) => apiPost(...args),
  getErrorMessage: (err: unknown) => (err instanceof Error ? err.message : "error"),
}));

const { usePlaceOrder } = await import("./use-place-order");

const emptyPassenger = (): PassengerInput => ({ passengerName: "", passengerId: "" });
const messages = { missingItem: "pick a class", seatsNotReady: "pick seats", notAccepted: "rejected" };

function setup(ticketItemId: number | null = 5, maxQuantity = 3) {
  return renderHook((props: { max: number }) =>
    usePlaceOrder({ ticketItemId, maxQuantity: props.max, emptyPassenger, messages }),
    { initialProps: { max: maxQuantity } },
  );
}

const sentKeys = () => apiPost.mock.calls.map(([, body]) => (body as { idempotencyKey: string }).idempotencyKey);

describe("usePlaceOrder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seatState.effectiveAutoAssign = false;
    seatState.isSeatsReady = true;
  });

  it("keeps one passenger row per ticket and never exceeds the stock", () => {
    const { result, rerender } = setup(5, 3);

    act(() => result.current.adjustQuantity(+5));
    expect(result.current.quantity).toBe(3);
    expect(result.current.passengers).toHaveLength(3);

    rerender({ max: 1 }); // stock dropped (e.g. another seat class picked)
    expect(result.current.quantity).toBe(1);
    expect(result.current.passengers).toHaveLength(1);
  });

  it("sends the picked seats and goes to checkout when accepted", async () => {
    apiPost.mockResolvedValue({ accepted: true, orderNumber: "ORD9" });
    const { result } = setup();
    act(() => result.current.adjustQuantity(+1));
    act(() => result.current.updatePassenger(0, "passengerName", "An"));

    await act(() => result.current.submit({ orderNotes: "window" }));

    const body = apiPost.mock.calls[0][1];
    expect(body).toMatchObject({ ticketItemId: 5, quantity: 2, orderNotes: "window" });
    expect(body.passengers).toEqual([
      { passengerName: "An", passengerId: "", seatNumber: "A1" },
      { passengerName: "", passengerId: "", seatNumber: "A2" },
    ]);
    expect(push).toHaveBeenCalledWith("/checkout/ORD9");
  });

  it("omits seat numbers when seats are auto-assigned", async () => {
    seatState.effectiveAutoAssign = true;
    apiPost.mockResolvedValue({ accepted: true, orderNumber: "ORD9" });
    const { result } = setup();

    await act(() => result.current.submit());

    expect(apiPost.mock.calls[0][1].passengers[0]).not.toHaveProperty("seatNumber");
  });

  it("uses a fresh idempotency key after a rejection, and refreshes the seat map", async () => {
    apiPost.mockResolvedValueOnce({ accepted: false, failureCode: "SOLD_OUT", message: "" });
    apiPost.mockResolvedValueOnce({ accepted: true, orderNumber: "ORD2" });
    const { result } = setup();

    await act(() => result.current.submit());
    expect(result.current.submitError).toBe("SOLD_OUT");
    expect(seatState.refreshSeats).toHaveBeenCalled();

    await act(() => result.current.submit());
    const [first, second] = sentKeys();
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("does not call the API when nothing can be ordered yet", async () => {
    const { result } = setup(null);
    await act(() => result.current.submit());
    expect(result.current.submitError).toBe("pick a class");

    seatState.isSeatsReady = false;
    const ready = setup(5);
    await act(() => ready.result.current.submit());
    expect(ready.result.current.submitError).toBe("pick seats");
    expect(apiPost).not.toHaveBeenCalled();
  });
});
