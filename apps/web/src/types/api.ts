// Shared API types for the vetautet frontend.
// These mirror the REST contract exposed by the NestJS API gateway.

export type UserRole = "USER" | "ADMIN" | "STAFF";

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

export type PaymentMethod = "CASH" | "VNPAY" | "MOMO" | "CREDIT_CARD";
export type DeliveryMethod = "E_TICKET" | "POSTAL";

export type PassengerType = "ADULT" | "CHILD" | "SENIOR" | "STUDENT" | "DISABLED";

export interface PassengerInput {
  /** Missing = an adult. Decides the fare. */
  passengerType?: PassengerType;
  passengerName: string;
  passengerId: string;
  // Filled in by the backend from the trip; empty for tickets that belong to no trip. Never asked of the customer.
  departureStation?: string;
  arrivalStation?: string;
  departureTime?: string;
  seatClass?: string;
  seatNumber?: string;
}

export interface PlaceOrderRequest {
  ticketItemId: number | string;
  quantity: number;
  /** The price per ticket on screen: the server refuses a higher one instead of charging it. */
  expectedUnitPrice?: number;
  /** The same for the whole order, concessions included. */
  expectedTotal?: number;
  /** The unpaid order of the way out, when this is the way back. */
  pairedWith?: string;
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
  /** Set when the customer still has to pay on the provider's page. */
  paymentUrl?: string;
}

export interface PassengerDetail extends PassengerInput {
  ticketPrice: string;
  /** What the ticket's QR code says; only while the ticket is valid. */
  ticketCode?: string;
  /** Set when this ticket alone was returned or exchanged. */
  returnedAt?: string;
  refundAmount?: string;
  /** The order replacing this ticket; it waits for payment until returnedAt is set. */
  exchangedTo?: string;
  usedAt?: string;
}

/** What returning an order costs and gives back; message says why when it is refused. */
export interface CancellationResponse {
  accepted: boolean;
  failureCode: string;
  message: string;
  feePercent: number;
  feeAmount: string;
  refundAmount: string;
}

/** What moving tickets to another train costs. */
export interface ExchangeQuote {
  accepted: boolean;
  failureCode: string;
  message: string;
  feeAmount: string;
  difference: string;
  total: string;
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
  /** Empty unless money goes or went back. */
  refundAmount?: string;
  /** The other half of a round trip. */
  pairedOrder?: string;
  /** The order whose tickets this one replaces. */
  exchangeOf?: string;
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

export type AdminNotificationType =
  | "ORDER_PLACED"
  | "ORDER_PAYMENT_SUBMITTED"
  | "ORDER_PAID"
  | "ORDER_CANCELLED"
  | "ORDER_EXPIRED";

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
  /** The running promotion behind priceFlash; empty outside promotions. */
  promotionName?: string;
  promotionEndsAt?: string;
  /** What it costs outside promotions; priceOriginal is the list price. */
  regularPrice?: number;
  /** An order for more tickets pays regularPrice; 0 = no limit. */
  promotionTicketsLeft?: number;
  /** Per kind of passenger; regularPrice is without the promotion. */
  fares?: { passengerType: PassengerType; price: number; regularPrice: number }[];
}

export interface SeatWatch {
  tripId: number;
  ticketItemId: number;
  quantity: number;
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

// --- Chatbot knowledge base (admin) ---

export type KnowledgeSourceKind = "policy" | "catalog";
export type KnowledgeSourceStatus = "pending" | "ingesting" | "ready" | "failed";

export interface KnowledgeSourceSummary {
  id: string;
  kind: KnowledgeSourceKind;
  title: string;
  status: KnowledgeSourceStatus;
  error: string | null;
  chunkCount: number;
  entityCount: number;
  updatedAt: string;
  ingestedAt: string | null;
  size: number;
}

export interface KnowledgeSource extends Omit<KnowledgeSourceSummary, "size"> {
  content: string;
}

export interface KnowledgeIndexStats {
  ready: boolean;
  chunks: number;
  entities: number;
  relations: number;
}

export interface KnowledgeSourceListResponse {
  sources: KnowledgeSourceSummary[];
  index: KnowledgeIndexStats;
}

export interface KnowledgeRetrievedChunk {
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  heading: string;
  content: string;
  score: number;
  via: string[];
}

export interface KnowledgeRetrievalResult {
  query: string;
  chunks: KnowledgeRetrievedChunk[];
  facts: { source: string; type: string; target: string; description: string }[];
  entities: { name: string; type: string; score: number }[];
}

// --- Support chatbot ---

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatHistoryMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string | null;
}

export type ChatStreamEvent =
  | { type: "delta"; messageId: string; text: string }
  | { type: "message"; messageId: string; text: string }
  | { type: "tool"; callId: string; name: string; status: "running" | "done" | "error" }
  | { type: "done" }
  | { type: "error"; code: "refusal" | "failed" | "timeout"; message: string };

// --- Promotions (flash sales, special events). Times are Vietnam wall clock without an offset. ---

export type PromotionKind = "FLASH_SALE" | "SPECIAL_EVENT";

export interface PromotionItem {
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

export interface Promotion {
  id: number;
  kind: PromotionKind;
  name: string;
  description: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  published: boolean;
  itemCount: number;
  items: PromotionItem[];
  /** Tickets sold at the promotion price at most; 0 = no limit. */
  maxTickets: number;
  /** Only counted while there is a limit. */
  ticketsSold: number;
}

/** GET /home: everything the home screen needs. */
export interface HomeResponse {
  stations: Station[];
  promotions: Promotion[];
}

// --- Back office ---

export interface AdminTripClass {
  /** 0 or missing for a class of a new trip. */
  ticketItemId: number;
  seatClass: string;
  seatsTotal: number;
  seatsHeld: number;
  /** The list price, shown struck through when price is lower. */
  priceOriginal: number;
  price: number;
}

export interface AdminTrip {
  id: number;
  trainName: string;
  departureTime: string;
  arrivalTime: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  cancelled: boolean;
  seatClasses: AdminTripClass[];
}

export interface SalesTotals {
  revenue: number;
  paidOrders: number;
  ticketsSold: number;
  placedOrders: number;
}

export interface DailySales {
  date: string;
  revenue: number;
  paidOrders: number;
  ticketsSold: number;
}

export interface AdminOverview {
  current: SalesTotals;
  /** The period of the same length right before. */
  previous: SalesTotals;
  daily: DailySales[];
  statuses: { status: string; total: number }[];
  /** Empty codes: tickets that belong to no train trip. */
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

export interface AdminOrderSummary {
  orderNumber: string;
  userId: number;
  username: string;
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

export interface AdminOrdersResponse {
  orders: AdminOrderSummary[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminOrderDetail extends OrderDetail {
  username: string;
  saga: SagaLookupResponse | null;
}
