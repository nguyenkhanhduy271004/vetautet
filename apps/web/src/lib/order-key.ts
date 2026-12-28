import { generateUuid } from "@/lib/uuid";
import type { PlaceOrderRequest } from "@/types/api";

type OrderContent = Omit<PlaceOrderRequest, "idempotencyKey">;

/**
 * Decides when an order attempt is a repeat of the previous one. The server creates at most one order per key,
 * so the key stays the same until the server itself says no: after a network error or a timeout the order may
 * well exist, and repeating the key returns that order instead of creating a second one.
 */
export class OrderKey {
  private key = "";
  private content = "";

  /** Same content, same key. Changed content is another order, or the customer would get the old choices back. */
  keyFor(order: OrderContent): string {
    // The payment method can still be changed at checkout, and the price is the server's: neither makes another order.
    const content = JSON.stringify({ ...order, paymentMethod: undefined, expectedUnitPrice: undefined, expectedTotal: undefined });
    if (!this.key || content !== this.content) {
      this.key = generateUuid();
      this.content = content;
    }
    return this.key;
  }

  /** The server answered with accepted=false. Only "still being processed" leaves the outcome open. */
  rejected(failureCode: string): void {
    if (failureCode !== "DUPLICATE_IN_PROGRESS") this.key = "";
  }
}
