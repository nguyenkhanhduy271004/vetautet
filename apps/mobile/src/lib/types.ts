// Mirrors the REST contract exposed by the NestJS gateway (same shapes as apps/web/src/types/api.ts).

export type UserRole = "USER" | "ADMIN";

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

export interface PassengerInput {
  passengerName: string;
  passengerId: string;
  seatNumber?: string;
}

export interface PlaceOrderRequest {
  ticketItemId: number;
  quantity: number;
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
