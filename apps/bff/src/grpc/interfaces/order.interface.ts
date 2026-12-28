// Hand-written twins of proto/order.proto (field names as @grpc/proto-loader emits them:
// snake_case -> camelCase). Kept here only for compile-time typing of the dynamically loaded stub.

export interface PassengerWire {
  passengerName: string;
  passengerId: string;
  departureStation: string;
  arrivalStation: string;
  departureTime: string;
  seatClass: string;
  seatNumber: string;
  passengerType: string;
}

export interface PlaceOrderRequestWire {
  userId: number;
  ticketItemId: number;
  quantity: number;
  /** 0 = not checked. */
  expectedUnitPrice: number;
  /** The same for the whole order, concessions included. */
  expectedTotal: number;
  /** An unpaid order of the same user that this one makes a round trip with; empty = none. */
  pairedWith: string;
  idempotencyKey: string;
  paymentMethod: string;
  deliveryMethod: string;
  recipientName: string;
  recipientContact: string;
  terminalId: string;
  orderNotes: string;
  passengers: PassengerWire[];
}

export interface PlaceOrderResponseWire {
  accepted: boolean;
  orderNumber: string;
  failureCode: string;
  message: string;
  paymentDeadline: string;
  /** Set when the customer still has to pay on this page. */
  paymentUrl: string;
}

export interface PayOrderRequestWire {
  orderNumber: string;
  userId: number;
  paymentMethod: string;
  clientIp: string;
  locale: string;
  callbackBaseUrl: string;
  returnUrl: string;
}

export type PaymentCallbackCode = 'RECORDED' | 'ALREADY_RECORDED' | 'NOT_FOUND' | 'INVALID_AMOUNT' | 'INVALID_SIGNATURE';

export interface PaymentCallbackResponseWire {
  code: PaymentCallbackCode;
  orderNumber: string;
  paid: boolean;
  returnUrl: string;
}

export interface PassengerDetailWire extends PassengerWire {
  ticketPrice: string;
  /** Set when this ticket alone was returned or exchanged. */
  returnedAt: string;
  refundAmount: string;
  /** The order replacing it; awaiting payment until returnedAt is set. */
  exchangedTo: string;
  usedAt: string;
}

export interface OrderDetailWire {
  orderNumber: string;
  userId: number;
  ticketItemId: number;
  quantity: number;
  totalAmount: string;
  terminalId: string;
  orderDate: string;
  orderNotes: string;
  paymentDeadline: string;
  status: string;
  sagaStep: string;
  sagaStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  shippingStatus: string;
  trackingCode: string;
  recipientName: string;
  /** Email or phone, as typed. */
  recipientContact: string;
  /** Empty unless money goes or went back. */
  refundAmount: string;
  /** The other half of a round trip. */
  pairedOrder: string;
  /** The order whose tickets this one replaces. */
  exchangeOf: string;
  passengers: PassengerDetailWire[];
}

export interface CancellationResponseWire {
  accepted: boolean;
  /** See CancellationResponse in proto/order.proto. */
  failureCode: string;
  feePercent: number;
  feeAmount: string;
  refundAmount: string;
}

export interface ExchangeQuoteResponseWire {
  accepted: boolean;
  failureCode: string;
  feeAmount: string;
  difference: string;
  total: string;
}

export interface ExchangeTicketsRequestWire {
  orderNumber: string;
  userId: number;
  tickets: number[];
  ticketItemId: number;
  seatNumbers: string[];
  expectedTotal: number;
  idempotencyKey: string;
}

export interface CheckTicketResponseWire {
  /** Empty = may board. */
  failureCode: string;
  orderStatus: string;
  trainName: string;
  usedAt: string;
  passenger: PassengerDetailWire | null;
}

export interface AdminTripClassWire {
  ticketItemId: number;
  seatClass: string;
  seatsTotal: number;
  seatsHeld: number;
  priceOriginal: number;
  price: number;
}

export interface AdminTripWire {
  id: number;
  trainName: string;
  departureTime: string;
  arrivalTime: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  cancelled: boolean;
  seatClasses: AdminTripClassWire[];
}

export interface AdminSaveTripRequestWire {
  id: number;
  originCode: string;
  destinationCode: string;
  trainName: string;
  departureTime: string;
  arrivalTime: string;
  days: number;
  seatClasses: Omit<AdminTripClassWire, 'seatsHeld'>[];
}

export interface ListUserOrdersResponseWire {
  orders: OrderDetailWire[];
}

export interface TicketDetailWire {
  id: number;
  name: string;
  description: string;
  stockInitial: number;
  stockAvailable: number;
  stockPrepared: boolean;
  priceOriginal: number;
  priceFlash: number;
  saleStartTime: string;
  saleEndTime: string;
  status: number;
  activityId: number;
  updatedAt: string;
  createdAt: string;
  version: number;
}

export interface ListTicketsResponseWire {
  tickets: TicketDetailWire[];
}

export interface AdminSagaInfoWire {
  found: boolean;
  sagaId: string;
  orderNumber: string;
  step: string;
  status: string;
  version: number;
  lastError: string;
  updatedAt: string;
}

export interface AdminStockInfoWire {
  ticketItemId: number;
  redisStock: number;
  warmed: boolean;
}

export interface AdminEnsurePartitionsResponseWire {
  message: string;
}

export interface StationInfoWire {
  id: number;
  code: string;
  name: string;
  region: string;
}

export interface ListStationsResponseWire {
  stations: StationInfoWire[];
}

export interface SearchTripsRequestWire {
  originCode: string;
  destinationCode: string;
  date: string;
  page: number;
  limit: number;
  seatClass: string;
  minPrice: number;
  maxPrice: number;
  timeOfDay: string;
  sort: string;
}

export interface SeatClassOptionWire {
  ticketItemId: number;
  seatClass: string;
  priceOriginal: number;
  priceFlash: number;
  stockAvailable: number;
  /** Empty outside promotions. */
  promotionName: string;
  promotionEndsAt: string;
  /** What it costs outside promotions; priceOriginal is the list price. */
  regularPrice: number;
  /** An order for more pays regularPrice; 0 = no limit. */
  promotionTicketsLeft: number;
  /** What each kind of passenger pays right now. */
  fares: { passengerType: string; price: number; regularPrice: number }[];
}

export interface TripSearchResultWire {
  tripId: number;
  trainName: string;
  departureTime: string;
  arrivalTime: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  seatClasses: SeatClassOptionWire[];
  lowestPrice: number;
}

export interface SearchTripsResponseWire {
  trips: TripSearchResultWire[];
  total: number;
  page: number;
  limit: number;
}

export interface PriceCalendarRequestWire {
  originCode: string;
  destinationCode: string;
  month: string;
}

export interface PriceCalendarEntryWire {
  date: string;
  lowestPrice: number;
}

export interface PriceCalendarResponseWire {
  entries: PriceCalendarEntryWire[];
}

export interface GetSeatMapRequestWire {
  ticketItemId: number;
}

export interface SeatInfoWire {
  seatNumber: string;
  available: boolean;
}

export interface SeatMapResponseWire {
  seats: SeatInfoWire[];
}

export interface AdminSalesTotalsWire {
  revenue: number;
  paidOrders: number;
  ticketsSold: number;
  placedOrders: number;
}

export interface AdminOverviewResponseWire {
  current: AdminSalesTotalsWire;
  previous: AdminSalesTotalsWire;
  daily: { date: string; revenue: number; paidOrders: number; ticketsSold: number }[];
  statuses: { status: string; total: number }[];
  routes: {
    originCode: string;
    originName: string;
    destinationCode: string;
    destinationName: string;
    revenue: number;
    ticketsSold: number;
  }[];
  upcomingTrips: {
    tripId: number;
    trainName: string;
    departureTime: string;
    originName: string;
    destinationName: string;
    seatsTotal: number;
    seatsHeld: number;
  }[];
  attention: { paidWithoutTicket: number; compensationFailed: number; stuck: number };
}

export interface AdminListOrdersRequestWire {
  from: string;
  to: string;
  status: string;
  needsAttention: boolean;
  keyword: string;
  userId: number;
  page: number;
  limit: number;
}

export interface AdminOrderSummaryWire {
  orderNumber: string;
  userId: number;
  quantity: number;
  totalAmount: number;
  orderDate: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  sagaStatus: string;
  ticketName: string;
  trainName: string;
  departureTime: string;
  originName: string;
  destinationName: string;
}

export interface AdminListOrdersResponseWire {
  orders: AdminOrderSummaryWire[];
  total: number;
  page: number;
  limit: number;
}

export interface PromotionItemWire {
  ticketItemId: number;
  tripId: number;
  trainName: string;
  departureTime: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  seatClass: string;
  regularPrice: number;
  salePrice: number;
}

export interface PromotionWire {
  id: number;
  kind: string;
  name: string;
  description: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  published: boolean;
  itemCount: number;
  items: PromotionItemWire[];
  /** 0 = no limit; ticketsSold is only counted while there is one. */
  maxTickets: number;
  ticketsSold: number;
}

export interface AdminSavePromotionRequestWire {
  id: number;
  kind: string;
  name: string;
  description: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  ticketItemIds: number[];
  maxTickets: number;
}

type Metadata = import('@grpc/grpc-js').Metadata;
type Observable<T> = import('rxjs').Observable<T>;

export interface OrderServiceClient {
  placeOrder(data: PlaceOrderRequestWire, metadata?: Metadata): Observable<PlaceOrderResponseWire>;
  payOrder(data: PayOrderRequestWire, metadata?: Metadata): Observable<PlaceOrderResponseWire>;
  handlePaymentCallback(data: { provider: string; params: Record<string, string> }): Observable<PaymentCallbackResponseWire>;
  quoteCancellation(data: { orderNumber: string; userId: number; tickets: number[] }, metadata?: Metadata): Observable<CancellationResponseWire>;
  quoteExchange(data: { orderNumber: string; userId: number; tickets: number[]; ticketItemId: number }): Observable<ExchangeQuoteResponseWire>;
  exchangeTickets(data: ExchangeTicketsRequestWire): Observable<PlaceOrderResponseWire>;
  adminCheckTicket(data: { orderNumber: string; ticket: number; markUsed: boolean }, metadata?: Metadata): Observable<CheckTicketResponseWire>;
  adminListTrips(data: { from: string; to: string; originCode: string; destinationCode: string }, metadata?: Metadata): Observable<{ trips: AdminTripWire[] }>;
  adminGetTrip(data: { id: number }, metadata?: Metadata): Observable<AdminTripWire>;
  adminSaveTrip(data: AdminSaveTripRequestWire, metadata?: Metadata): Observable<AdminTripWire>;
  adminCancelTrip(data: { id: number }, metadata?: Metadata): Observable<AdminTripWire>;
  cancelOrder(data: { orderNumber: string; userId: number; expectedRefund: string; tickets: number[] }, metadata?: Metadata): Observable<CancellationResponseWire>;
  getOrder(data: { orderNumber: string }, metadata?: Metadata): Observable<OrderDetailWire>;
  listUserOrders(data: { userId: number; months: number; limit: number }, metadata?: Metadata): Observable<ListUserOrdersResponseWire>;
  listTickets(data: Record<string, never>, metadata?: Metadata): Observable<ListTicketsResponseWire>;
  getTicket(data: { ticketId: number; version: number }, metadata?: Metadata): Observable<TicketDetailWire>;
  adminGetSaga(data: { orderNumber: string }, metadata?: Metadata): Observable<AdminSagaInfoWire>;
  adminGetStock(data: { ticketItemId: number }, metadata?: Metadata): Observable<AdminStockInfoWire>;
  adminEnsurePartitions(data: Record<string, never>, metadata?: Metadata): Observable<AdminEnsurePartitionsResponseWire>;
  adminGetOverview(data: { from: string; to: string }, metadata?: Metadata): Observable<AdminOverviewResponseWire>;
  adminListOrders(data: AdminListOrdersRequestWire, metadata?: Metadata): Observable<AdminListOrdersResponseWire>;
  adminListPromotions(data: Record<string, never>, metadata?: Metadata): Observable<{ promotions: PromotionWire[] }>;
  adminGetPromotion(data: { id: number }, metadata?: Metadata): Observable<PromotionWire>;
  adminSavePromotion(data: AdminSavePromotionRequestWire, metadata?: Metadata): Observable<PromotionWire>;
  adminPublishPromotion(data: { id: number; published: boolean }, metadata?: Metadata): Observable<PromotionWire>;
  adminDeletePromotion(data: { id: number }, metadata?: Metadata): Observable<Record<string, never>>;
  adminListSellableItems(data: Record<string, never>, metadata?: Metadata): Observable<{ items: PromotionItemWire[] }>;
  listPromotions(data: Record<string, never>, metadata?: Metadata): Observable<{ promotions: PromotionWire[] }>;
  listStations(data: Record<string, never>, metadata?: Metadata): Observable<ListStationsResponseWire>;
  searchTrips(data: SearchTripsRequestWire, metadata?: Metadata): Observable<SearchTripsResponseWire>;
  getTrip(data: { tripId: number }, metadata?: Metadata): Observable<TripSearchResultWire>;
  getPriceCalendar(data: PriceCalendarRequestWire, metadata?: Metadata): Observable<PriceCalendarResponseWire>;
  getSeatMap(data: GetSeatMapRequestWire, metadata?: Metadata): Observable<SeatMapResponseWire>;
}
