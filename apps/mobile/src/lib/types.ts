// Mirrors the REST contract exposed by the NestJS gateway (same shapes as apps/web/src/types/api.ts).

export type UserRole = "USER" | "STAFF" | "ADMIN";

export interface User {
  id: number | string;
  username: string;
  email: string | null;
  role: UserRole;
  isActive: boolean;
  avatarPath?: string | null;
  createdAt?: string;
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
  code?: string;
}

export type PaymentMethod = "CASH" | "VNPAY" | "MOMO" | "CREDIT_CARD";
export type DeliveryMethod = "E_TICKET" | "POSTAL";

export type PassengerType = "ADULT" | "CHILD" | "SENIOR" | "STUDENT" | "DISABLED";

export interface PassengerInput {
  passengerName: string;
  passengerId: string;
  passengerType?: PassengerType;
  seatNumber?: string;
}

export interface PlaceOrderRequest {
  ticketItemId: number;
  quantity: number;
  /** The total on screen: the server refuses a higher one instead of charging it. */
  expectedTotal?: number;
  /** The unpaid order for the way out, when this one is the way back. */
  pairedWith?: string;
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  recipientName: string;
  recipientContact: string;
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

export interface PassengerDetail {
  passengerName: string;
  passengerId: string;
  departureStation?: string;
  arrivalStation?: string;
  departureTime?: string;
  seatClass?: string;
  seatNumber?: string;
  passengerType?: PassengerType;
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

export interface ExchangeQuote {
  accepted: boolean;
  message: string;
  feeAmount: string;
  /** New fares minus old fares; negative when the new train is cheaper. */
  difference: string;
  total: string;
}

export interface SeatWatch {
  ticketItemId: number;
}

/** What the gate sees after scanning a ticket. */
export interface TicketCheck {
  valid: boolean;
  reason: string;
  message: string;
  orderNumber?: string;
  trainName?: string;
  usedAt?: string;
  passenger?: PassengerDetail | null;
}

export interface OrdersResponse {
  orders: OrderDetail[];
}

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
  /** What it costs outside promotions; priceOriginal is the list price. */
  regularPrice?: number;
  /** An order for more tickets pays regularPrice; 0 = no limit. */
  promotionTicketsLeft?: number;
  /** What each kind of passenger pays; regularPrice when the promotion does not apply. */
  fares?: { passengerType: PassengerType; price: number; regularPrice: number }[];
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

export interface TripSearchResponse {
  trips: TripSearchResult[];
  total: number;
  page: number;
  limit: number;
}

export interface SeatInfo {
  seatNumber: string;
  available: boolean;
}

export interface SeatMapResponse {
  seats: SeatInfo[];
}

export interface PriceCalendarEntry {
  date: string;
  lowestPrice: number;
}

export interface PriceCalendarResponse {
  entries: PriceCalendarEntry[];
}

export type TimeOfDay = "MORNING" | "AFTERNOON" | "EVENING" | "NIGHT";
export type TripSortOption = "PRICE_ASC" | "PRICE_DESC" | "DEPARTURE_ASC" | "DURATION_ASC";

export interface PromotionItem {
  ticketItemId: number;
  tripId: number;
  trainName: string;
  departureTime: string;
  originName: string;
  destinationName: string;
  seatClass: string;
  regularPrice: number;
  salePrice: number;
}

export interface Promotion {
  id: number;
  kind: "FLASH_SALE" | "SPECIAL_EVENT";
  name: string;
  description: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  itemCount: number;
  items: PromotionItem[];
  /** Tickets sold at the promotion price at most; 0 = no limit. */
  maxTickets: number;
  ticketsSold: number;
}

/** GET /home: everything the home screen needs in one call. */
export interface HomeResponse {
  stations: Station[];
  promotions: Promotion[];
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
