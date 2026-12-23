import type vi from "../vi/tickets";

const tickets: typeof vi = {
  list: {
    title: "Single tickets & Flash Sale releases",
    subtitle: "Pick tickets on sale by seat class or promotion",
    searchByStation: "Search by departure / arrival station",
    tabs: {
      all: "All tickets",
      flash: "Flash Sale",
      available: "Available"
    },
    searchPlaceholder: "Search ticket name or description…",
    emptyTitle: "No matching tickets",
    emptyDescription: "Try changing the filters or search trips by route instead.",
    code: "Code #{id}",
    flashLimited: "Limited Flash Sale price",
    stockLabel: "Stock on sale",
    stockRemaining: "{available} / {initial} left",
    viewDetail: "View details",
    bookNow: "Book now"
  },
  status: {
    onSale: "On sale",
    paused: "Paused"
  },
  detail: {
    checkingSession: "Checking your session…",
    backToList: "Back to tickets on sale",
    ticketCode: "Ticket #{id}",
    flashPrice: "Flash Sale price",
    decreaseQuantity: "Decrease quantity",
    increaseQuantity: "Increase quantity",
    stockRemaining: "Stock remaining",
    saleWindow: "Sale period: {start} → {end}",
    chooseSeats: "Choose seats",
    recipientSection: "Recipient & notes",
    recipientName: "Recipient name",
    recipientNamePlaceholder: "e.g. Nguyen Van An",
    contact: "Contact",
    contactPlaceholder: "Phone number or email",
    terminalId: "Terminal ID",
    optional: "(optional)",
    orderNotes: "Order notes",
    passengersSection: "Passenger details ({count})",
    passengerN: "Passenger {n}",
    fullName: "Full name",
    idNumber: "ID / passport number",
    seatClass: "Seat class",
    departureStation: "From station",
    arrivalStation: "To station",
    seatNumberOf: "Seat number for passenger {n}",
    seatNumber: "Seat",
    seatNotChosen: "Not selected",
    seatAuto: "Automatic",
    departureTime: "Departure time",
    paymentSection: "Payment & delivery",
    paymentMethod: "Payment method",
    deliveryMethod: "Delivery method",
    summary: "Order summary",
    product: "Product",
    unitPrice: "Unit price",
    quantity: "Quantity",
    flashSavings: "Flash Sale savings",
    total: "Total",
    soldOut: "Sold out",
    submitting: "Booking…",
    submit: "Book and pay",
    secureRedirect: "You'll be redirected to the secure payment page automatically",
    seatsRequired: "Please select enough seats or let the system assign seats for you.",
    orderNotAccepted: "The booking was not accepted"
  }
};

export default tickets;
