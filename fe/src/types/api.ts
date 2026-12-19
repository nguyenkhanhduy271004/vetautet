// Shared API types for the vetautet frontend.
// These mirror the REST contract exposed by the NestJS API gateway.

export type UserRole = "USER" | "ADMIN";

export interface User {
  id: number | string;
  username: string;
  email: string | null;
  role: UserRole;
  isActive: boolean;
  avatarPath?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error: string;
}

export interface TicketDetail {
  id: number | string;
  name: string;
  description: string;
  stockInitial: number;
  stockAvailable: number;
  stockPrepared: number;
  priceOriginal: number;
  priceFlash: number;
  saleStartTime: string;
  saleEndTime: string;
  status: number;
  activityId: number | string;
  updatedAt: string;
  createdAt: string;
  version: number;
}

export interface TicketsResponse {
  tickets: TicketDetail[];
}

export type PaymentMethod = "CASH" | "VNPAY" | "MOMO" | "CREDIT_CARD";
export type DeliveryMethod = "E_TICKET" | "POSTAL";

export interface PassengerInput {
  passengerName: string;
  passengerId: string;
  // Optional: the backend auto-fills these for trip-linked ticket items (trip search/booking
  // flow). Non-trip ticket purchases (/tickets/[id]) still collect and send all of them.
  departureStation?: string;
  arrivalStation?: string;
  departureTime?: string;
  seatClass?: string;
  seatNumber?: string;
}

export interface PlaceOrderRequest {
  ticketItemId: number | string;
  quantity: number;
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  recipientName: string;
  recipientContact: string;
  terminalId?: string;
  orderNotes?: string;
  passengers: PassengerInput[];
}

export interface PlaceOrderResponse {
  accepted: boolean;
  orderNumber: string;
  failureCode: string;
  message: string;
  paymentDeadline: string;
}

export interface PassengerDetail extends PassengerInput {
  ticketPrice: string;
}

export interface OrderDetail {
  orderNumber: string;
  userId: number | string;
  ticketItemId: number | string;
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
  passengers: PassengerDetail[];
}

export interface OrdersResponse {
  orders: OrderDetail[];
}

export interface SagaLookupResponse {
  found: boolean;
  sagaId: string;
  orderNumber: string;
  step: string;
  status: string;
  version: number;
  lastError: string;
  updatedAt: string;
}

export interface SagaStockResponse {
  ticketItemId: number | string;
  redisStock: number;
  warmed: boolean;
}

// --- Admin notifications (SSE) ---

export type AdminNotificationType = "ORDER_PLACED" | "ORDER_PAYMENT_SUBMITTED";

export interface AdminNotification {
  id: number;
  type: AdminNotificationType;
  title: string;
  message: string;
  data: {
    orderNumber?: string;
    userId?: number;
    username?: string;
    quantity?: number;
    totalAmount?: number;
    paymentMethod?: string;
    orderStatus?: string;
    occurredAt?: string;
  };
  readAt: string | null;
  createdAt: string;
}

export interface AdminNotificationListResponse {
  items: AdminNotification[];
  unreadCount: number;
  hasMore: boolean;
}

export interface SimpleMessageResponse {
  message: string;
}

// --- Trip search (train routes/schedules) ---

export interface Station {
  id: number | string;
  code: string;
  name: string;
  region: string;
}

export interface StationsResponse {
  stations: Station[];
}

export interface SeatClassOption {
  ticketItemId: number | string;
  seatClass: string;
  priceOriginal: number;
  priceFlash: number;
  stockAvailable: number;
}

export interface TripSearchResult {
  tripId: number | string;
  trainName: string;
  departureTime: string;
  arrivalTime: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  seatClasses: SeatClassOption[];
  lowestPrice: number;
}

// --- Seat map (per seat class / "carriage") ---

export interface SeatInfo {
  seatNumber: string;
  available: boolean;
}

export interface SeatMapResponse {
  seats: SeatInfo[];
}

export interface TripSearchResponse {
  trips: TripSearchResult[];
  total: number;
  page: number;
  limit: number;
}

export interface PriceCalendarEntry {
  date: string;
  lowestPrice: number;
}

export interface PriceCalendarResponse {
  entries: PriceCalendarEntry[];
}

export type TimeOfDay = "MORNING" | "AFTERNOON" | "EVENING" | "NIGHT";

export type TripSortOption =
  | "PRICE_ASC"
  | "PRICE_DESC"
  | "DEPARTURE_ASC"
  | "DURATION_ASC";

// --- Admin i18n message editor ---

export interface I18nMessageItem {
  key: string;
  vi: string | null;
  en: string | null;
  updatedAt: string | null;
}

export interface I18nMessageListResponse {
  items: I18nMessageItem[];
}

export interface I18nMessageUpdateRequest {
  vi?: string;
  en?: string;
}

export interface I18nReloadResponse {
  count: number;
}
