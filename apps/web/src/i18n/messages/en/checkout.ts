import type vi from "../vi/checkout";

const checkout: typeof vi = {
  steps: {
    created: "Created",
    payment: "Payment",
    inventory: "Seat hold",
    shipping: "Ticket issue",
    completed: "Completed"
  },
  payNotAccepted: "Payment was not accepted",
  paySent: "Payment request sent",
  payFailed: "The payment was not completed. Your seats are still on hold: try again or choose another method.",
  payRefunded: "Your payment arrived after the hold had ended. The full amount will be returned to the account you used.",
  banner: {
    successTitle: "Booking & payment successful!",
    successBodyPrefix: "Order",
    successBodySuffix: "has been fully processed. Have a safe trip!",
    viewMyOrders: "View my orders",
    failedTitle: "Order unsuccessful ({status})",
    failedBodyPrefix: "Order",
    failedBodySuffix: "is now {status}. Please check again or book a new trip.",
    awaitingTitle: "Awaiting payment",
    awaitingBody: "Choose a payment method and complete payment so we can hold your seats and issue tickets for order",
    holdRemaining: "Seats held for",
    processingTitle: "Processing your order…",
    processingBody: "Status refreshes automatically every {seconds} seconds until complete."
  },
  progress: {
    order: "Order",
    subtitle: "Order processing & ticket issuing progress",
    polling: "Checking status automatically every {seconds} seconds..."
  },
  passengers: {
    title: "Passengers & tickets ({count})",
    passenger: "Passenger",
    seat: "Seat",
    route: "Route",
    departure: "Departure",
    price: "Fare"
  },
  info: {
    title: "Transaction & delivery details",
    orderDate: "Order date",
    quantity: "Tickets",
    ticketCount: "{count} tickets",
    paymentStatus: "Payment status",
    paymentMethod: "Payment method",
    shippingStatus: "Issue / delivery status",
    trackingCode: "Tracking code",
    trackingCodeColon: "Tracking code:",
    saga: "Saga step / status"
  },
  pay: {
    title: "Pay for order",
    total: "Total",
    chooseMethod: "Choose a payment method",
    paying: "Processing payment…",
    payNow: "Pay now",
    orderStatus: "Order status",
    payment: "Payment",
    backToOrders: "Back to my orders",
    secured: "Secure, real-time synced transaction"
  },
  ticketQr: {
    title: "Boarding QR codes",
    hint: "Each passenger shows their own code with their original ID. Do not share these codes.",
    alt: "Ticket QR code for {name}"
  },
  ticketState: {
    used: "Used",
    exchanging: "Exchange pending",
    exchanged: "Exchanged",
    returned: "Returned"
  },
  pair: {
    title: "Round trip",
    other: "The other way",
    totalBoth: "Total for both ways",
    paidTogether: "You pay for both ways at once.",
    add: "Add a return trip"
  },
  exchange: {
    start: "Change to another train",
    title: "Exchange tickets",
    rules: "Each ticket can be exchanged once, at least 24 hours before departure, on the same route. An exchanged ticket cannot be returned.",
    date: "New date",
    noTrips: "No train has enough seats on this day. Try another date.",
    fee: "Exchange fee",
    difference: "Price difference",
    total: "To pay",
    cheaper: "If the new train is cheaper, the difference is not refunded.",
    confirm: "Exchange and pay",
    pending: "Your old tickets stay valid until you have paid.",
    replaces: "This order replaces tickets of order",
    replacedBy: "These tickets were exchanged for another order",
    openNew: "Open the new order"
  },
  chooseTickets: "Choose tickets",
  returnTicket: {
    start: "Return tickets",
    done: "You have returned the tickets of this order",
    title: "Return {count} ticket(s)?",
    fee: "Return fee ({percent}%)",
    refund: "You get back",
    warning: "The QR codes stop working at once. This cannot be undone.",
    keep: "Keep tickets",
    confirm: "Return tickets",
    refunded: "Refund: {amount}, to your original payment method within 3 to 7 working days.",
    refundedCash: "Refund: {amount}, paid out at the ticket counter."
  },
  payment: {
    unavailable: "Not available yet",
    methods: {
      VNPAY: {
        label: "VNPay QR / ATM",
        description: "Scan a QR code or use a domestic card"
      },
      MOMO: {
        label: "MoMo wallet",
        description: "Fast payment via e-wallet"
      },
      CREDIT_CARD: {
        label: "Credit / debit card",
        description: "Visa, Mastercard, JCB"
      },
      CASH: {
        label: "Cash",
        description: "Pay at the counter / on pickup"
      }
    },
    delivery: {
      E_TICKET: {
        label: "E-ticket",
        description: "Get your ticket code online right after checkout"
      },
      POSTAL: {
        label: "Paper ticket by post",
        description: "Delivered to your door by courier"
      }
    }
  }
};

export default checkout;
