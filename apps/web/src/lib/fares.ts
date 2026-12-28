import { promotionApplies, unitPrice } from "@/lib/promotion";
import type { OrderDetail, PassengerDetail, PassengerInput, PassengerType, SeatClassOption } from "@/types/api";

export const PASSENGER_TYPES: PassengerType[] = ["ADULT", "CHILD", "SENIOR", "STUDENT", "DISABLED"];

/** What one passenger pays in an order for `quantity` tickets. The server works the fares out; this only picks one. */
export function fareOf(sc: SeatClassOption, type: PassengerType = "ADULT", quantity = 1): number {
  const fare = sc.fares?.find((f) => f.passengerType === type);
  if (!fare) return unitPrice(sc, quantity);
  return sc.promotionName && !promotionApplies(sc, quantity) ? fare.regularPrice : fare.price;
}

export function totalOf(sc: SeatClassOption, passengers: Pick<PassengerInput, "passengerType">[]): number {
  return passengers.reduce((sum, p) => sum + fareOf(sc, p.passengerType, passengers.length), 0);
}

export type TicketState = "valid" | "used" | "exchanging" | "exchanged" | "returned";

export function ticketState(p: PassengerDetail): TicketState {
  if (p.returnedAt) return p.exchangedTo ? "exchanged" : "returned";
  if (p.exchangedTo) return "exchanging";
  return p.usedAt ? "used" : "valid";
}

/** Tickets that can still be returned or exchanged, with their position in the order (from 1), which names them. */
export function openTickets(order: OrderDetail): { position: number; ticket: PassengerDetail }[] {
  return order.passengers
    .map((ticket, index) => ({ position: index + 1, ticket }))
    .filter(({ ticket }) => ticketState(ticket) === "valid");
}

/** Returned by the customer, who paid a fee; an order the railway or the system closed is refunded in full. */
export function returnedByCustomer(order: OrderDetail): boolean {
  if (!Number(order.refundAmount) || order.exchangeOf) return false;
  const closed = order.passengers.filter((p) => !p.returnedAt);
  const paid = closed.length ? closed.reduce((sum, p) => sum + Number(p.ticketPrice), 0) : Number(order.totalAmount);
  return Number(order.refundAmount) < paid;
}

/** The order that took over every ticket of this one; empty when it still has tickets of its own. */
export function replacedBy(order: OrderDetail): string {
  const { passengers } = order;
  return passengers.length > 0 && passengers.every((p) => ticketState(p) === "exchanged" || p.returnedAt)
    ? (passengers.find((p) => p.exchangedTo)?.exchangedTo ?? "")
    : "";
}
