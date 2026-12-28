import { describe, expect, it } from "vitest";
import type { OrderDetail, PassengerDetail, SeatClassOption } from "@/types/api";
import { fareOf, openTickets, replacedBy, returnedByCustomer, totalOf } from "./fares";

const seat: SeatClassOption = {
  ticketItemId: 1, seatClass: "A", priceOriginal: 600000, priceFlash: 400000, stockAvailable: 9,
  promotionName: "Sale", regularPrice: 500000, promotionTicketsLeft: 2,
  fares: [
    { passengerType: "ADULT", price: 400000, regularPrice: 500000 },
    { passengerType: "CHILD", price: 375000, regularPrice: 375000 },
  ],
};
const ticket = (p: Partial<PassengerDetail>) => ({ passengerName: "A", passengerId: "1", ticketPrice: "500000", ...p }) as PassengerDetail;
const order = (o: Partial<OrderDetail>) => ({ totalAmount: "1000000", refundAmount: "", passengers: [], ...o }) as OrderDetail;

describe("fares", () => {
  it("charges each passenger their own fare, and the everyday one when the promotion has too few tickets", () => {
    expect(totalOf(seat, [{}, { passengerType: "CHILD" }])).toBe(775000);
    expect(totalOf(seat, [{}, {}, { passengerType: "CHILD" }])).toBe(1375000);
  });

  it("falls back to the normal price for a server that sends no fares", () => {
    expect(fareOf({ ...seat, fares: undefined }, "CHILD")).toBe(400000);
  });
});

describe("tickets of an order", () => {
  it("offers only tickets that are still open, under their own numbers", () => {
    const passengers = [ticket({ returnedAt: "x" }), ticket({}), ticket({ usedAt: "x" }), ticket({ exchangedTo: "ORD2" }), ticket({})];
    expect(openTickets(order({ passengers })).map((t) => t.position)).toEqual([2, 5]);
  });

  it("knows a customer's return from a full refund, also after an earlier partial return", () => {
    expect(returnedByCustomer(order({ refundAmount: "900000" }))).toBe(true);
    expect(returnedByCustomer(order({ refundAmount: "1000000" }))).toBe(false);
    const passengers = [ticket({ returnedAt: "x" }), ticket({})];
    expect(returnedByCustomer(order({ totalAmount: "550000", refundAmount: "500000", passengers }))).toBe(false);
    expect(returnedByCustomer(order({ totalAmount: "550000", refundAmount: "450000", passengers }))).toBe(true);
  });

  it("names the order that replaced all tickets", () => {
    expect(replacedBy(order({ passengers: [ticket({ exchangedTo: "ORD2", returnedAt: "x" })] }))).toBe("ORD2");
    expect(replacedBy(order({ passengers: [ticket({ exchangedTo: "ORD2", returnedAt: "x" }), ticket({})] }))).toBe("");
  });
});
