import type vi from "../vi/orders";

const orders: typeof vi = {
  title: "My bookings",
  subtitle: "Track payment, seat holds and your booking history for the last 3 months.",
  bookNew: "Book a new trip",
  tabs: {
    all: "All orders",
    pending: "Awaiting payment / Processing",
    completed: "Completed",
    failed: "Cancelled / Expired"
  },
  emptyTitle: "No orders in this section yet",
  emptyDescription: "Train tickets you book will appear here so you can track and pay for them.",
  findTrains: "Find trains now",
  ticketCount: "{count} tickets",
  total: "Total",
  pay: "Pay",
  details: "Details",
  status: {
    CREATED: "Awaiting payment",
    PAYMENT_PROCESSING: "Processing payment",
    PAID: "Paid",
    INVENTORY_CONFIRMED: "Seats held",
    SHIPPING_ARRANGED: "Issuing tickets",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    CANCELED: "Cancelled",
    FAILED: "Failed",
    EXPIRED: "Expired",
    PENDING: "Pending",
    PROCESSING: "Processing",
    CAPTURED: "Paid",
    REFUNDED: "Refunded",
    ARRANGED: "Arranged",
    SHIPPED: "Shipping",
    DELIVERED: "Delivered",
    SUCCESS: "Successful"
  }
};

export default orders;
