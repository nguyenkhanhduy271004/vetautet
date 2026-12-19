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
}

export interface PlaceOrderRequestWire {
  userId: number;
  ticketItemId: number;
  quantity: number;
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
}

export interface PayOrderRequestWire {
  orderNumber: string;
  userId: number;
  paymentMethod: string;
}

export interface PassengerDetailWire extends PassengerWire {
  ticketPrice: string;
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
  passengers: PassengerDetailWire[];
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

type Metadata = import('@grpc/grpc-js').Metadata;
type Observable<T> = import('rxjs').Observable<T>;

export interface OrderServiceClient {
  placeOrder(data: PlaceOrderRequestWire, metadata?: Metadata): Observable<PlaceOrderResponseWire>;
  payOrder(data: PayOrderRequestWire, metadata?: Metadata): Observable<PlaceOrderResponseWire>;
  getOrder(data: { orderNumber: string }, metadata?: Metadata): Observable<OrderDetailWire>;
  listUserOrders(data: { userId: number; months: number; limit: number }, metadata?: Metadata): Observable<ListUserOrdersResponseWire>;
  listTickets(data: Record<string, never>, metadata?: Metadata): Observable<ListTicketsResponseWire>;
  getTicket(data: { ticketId: number; version: number }, metadata?: Metadata): Observable<TicketDetailWire>;
  adminGetSaga(data: { orderNumber: string }, metadata?: Metadata): Observable<AdminSagaInfoWire>;
  adminGetStock(data: { ticketItemId: number }, metadata?: Metadata): Observable<AdminStockInfoWire>;
  adminEnsurePartitions(data: Record<string, never>, metadata?: Metadata): Observable<AdminEnsurePartitionsResponseWire>;
  listStations(data: Record<string, never>, metadata?: Metadata): Observable<ListStationsResponseWire>;
  searchTrips(data: SearchTripsRequestWire, metadata?: Metadata): Observable<SearchTripsResponseWire>;
  getTrip(data: { tripId: number }, metadata?: Metadata): Observable<TripSearchResultWire>;
  getPriceCalendar(data: PriceCalendarRequestWire, metadata?: Metadata): Observable<PriceCalendarResponseWire>;
  getSeatMap(data: GetSeatMapRequestWire, metadata?: Metadata): Observable<SeatMapResponseWire>;
}
