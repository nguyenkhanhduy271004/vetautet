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
