import type vi from "../vi/home";

const home: typeof vi = {
  hero: {
    title: "Tet train tickets and rail travel along the whole North – South line",
    subtitle: "Check schedules station by station, compare fares by date and hold your seat as soon as you book",
  },
  ticket: {
    header: "Passenger ticket",
    origin: "From",
    destination: "To",
    chooseOrigin: "Choose departure",
    chooseDestination: "Choose arrival",
    date: "Date",
    coach: "Coach",
    seat: "Seat",
    stampLine1: "Tet",
    stampLine2: "Ticket",
  },
  tabs: { byRoute: "Search by route", flashSale: "Flash Sale tickets" },
  errors: {
    chooseStations: "Please choose departure and arrival stations.",
    sameStation: "Departure and arrival stations must be different.",
    chooseDate: "Please choose a travel date.",
  },
  map: {
    title: "Which province are you going to?",
    subtitle: "Pick a province on the map or in the list to find its nearest station",
    province: "Province or city",
    choose: "Select a province or city",
    inside: "{station} station is in this province.",
    nearest: "Nearest station: {station}, about {km} km in a straight line.",
    setFrom: "From {station}",
    setTo: "To {station}",
  },
  suggestedRoutes: "Suggested routes",
  pillars: {
    pricing: {
      title: "Transparent fares",
      description: "List and Flash Sale prices are shown clearly, with no hidden fees at checkout",
    },
    hold: {
      title: "Seats held as you book",
      description: "See remaining seats per class and hold them the moment you create an order",
    },
    payment: {
      title: "VNPay, MoMo, card or cash",
      description: "Pick the payment method that suits you and confirm right on the page",
    },
    tracking: {
      title: "Track your order to the ticket",
      description: "Order status updates automatically until your ticket is issued",
    },
  },
  promo: {
    label: "Promotions",
    kind: {
      FLASH_SALE: "Flash sale",
      SPECIAL_EVENT: "Event",
    },
    days: "{count} days",
    endsIn: "Ends in",
    startsIn: "Starts in",
    until: "Until {time}",
    from: "From {time}",
    notYet: "Lower prices apply once the promotion starts.",
    more: "{count} more seat classes are discounted when you search for trips.",
    searchHint: "Choose stations and a date to see the trips on sale.",
    search: "Find a train",
  },
  featured: {
    title: "Tickets on sale",
    subtitle: "Limited single tickets, with seat counts updated in real time",
    remaining: "Remaining",
    book: "Book",
    endsAt: "Ends {date}",
    emptyTitle: "No single tickets to show here yet",
    emptyDescription: "Browse tickets on sale or search by route above",
    viewList: "View ticket list",
  },
  steps: {
    title: "Book in 4 steps",
    search: { title: "Find a trip", desc: "Choose departure, arrival and date, and compare fares by day" },
    choose: {
      title: "Choose seat class and passengers",
      desc: "See remaining seats per class and enter passenger details",
    },
    pay: { title: "Pay", desc: "VNPay, MoMo, card or cash, confirmed right on the page" },
    receive: { title: "Get your ticket", desc: "Your order updates itself and issues your ticket code" },
  },
};

export default home;
