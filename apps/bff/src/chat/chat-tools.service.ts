import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { OrderDetailWire } from '../grpc/interfaces/order.interface.js';
import { KnowledgeService } from '../knowledge/knowledge.service.js';

/** A tool failure the model should see and recover from (bad input, nothing found), not a server bug. */
export class ToolInputError extends Error {}

const STATION_CODE = /^[A-Z]{2,5}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const MONTHS_BEFORE = 5;
const MONTHS_AFTER = 2;
/** Trips listed per promotion; a big event can cover hundreds. */
const PROMOTION_ITEMS = 15;

/** The months (YYYY-MM) to look through for trains close to `date`; months that are over are left out. */
function monthsAround(date: string, today: string): string[] {
  const index = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const first = Math.max(index(today), index(date) - MONTHS_BEFORE);
  const last = Math.max(first, index(date) + MONTHS_AFTER);
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const month = first + i;
    return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * Runs the agent's tools. Every call is on behalf of whoever owns the conversation: the order
 * tools take the user from the session, never from the model's input, so a prompt cannot reach
 * someone else's orders, and a guest (no user) reaches none.
 */
@Injectable()
export class ChatToolsService {
  constructor(
    private readonly knowledge: KnowledgeService,
    private readonly javaOrderClient: JavaOrderClientService,
  ) {}

  async run(name: string, input: Record<string, unknown>, user: AuthenticatedUser | undefined): Promise<string> {
    switch (name) {
      case 'search_knowledge':
        return this.searchKnowledge(text(input, 'query', 300));
      case 'list_stations':
        return this.listStations();
      case 'search_trips':
        return this.searchTrips(code(input, 'origin_code'), code(input, 'destination_code'), matching(input, 'date', DATE));
      case 'price_calendar':
        return this.priceCalendar(code(input, 'origin_code'), code(input, 'destination_code'), matching(input, 'month', MONTH));
      case 'list_promotions':
        return this.listPromotions();
      case 'my_orders':
        return this.myOrders(signedIn(user), clampInt(input.limit, 1, 10, 5));
      case 'get_order':
        return this.getOrder(signedIn(user), text(input, 'order_number', 64));
      default:
        throw new ToolInputError(`Unknown tool ${name}`);
    }
  }

  private async searchKnowledge(query: string): Promise<string> {
    const result = await this.knowledge.search(query, { limit: 4 });
    if (!result.chunks.length) return 'Không tìm thấy tài liệu liên quan.';
    const passages = result.chunks.map((c, i) => `[${i + 1}] ${c.sourceTitle} › ${c.heading}\n${c.content}`);
    const facts = result.facts.slice(0, 8).map((f) => `- ${f.description}`);
    return `${passages.join('\n\n')}${facts.length ? `\n\nQuan hệ liên quan trong đồ thị tri thức:\n${facts.join('\n')}` : ''}`;
  }

  private async listStations(): Promise<string> {
    const { stations } = await this.javaOrderClient.listStations();
    return JSON.stringify(stations.map((s) => ({ code: s.code, name: s.name, region: s.region })));
  }

  private async searchTrips(origin: string, destination: string, date: string): Promise<string> {
    const { trips } = await this.javaOrderClient.searchTrips({
      originCode: origin,
      destinationCode: destination,
      date,
      page: 1,
      limit: 20,
      seatClass: '',
      minPrice: 0,
      maxPrice: 0,
      timeOfDay: '',
      sort: '',
    });
    if (!trips?.length) {
      await this.assertStations(origin, destination);
      return `Không có chuyến ${origin} → ${destination} ngày ${date}. ${await this.otherDays(origin, destination, date)}`.trim();
    }
    return JSON.stringify(
      trips.map((t) => ({
        train: t.trainName,
        departure: t.departureTime,
        arrival: t.arrivalTime,
        from: `${t.originName} (${t.originCode})`,
        to: `${t.destinationName} (${t.destinationCode})`,
        seat_classes: (t.seatClasses ?? []).map((s) => ({
          seat_class: s.seatClass,
          price: s.priceOriginal,
          promo_price: s.priceFlash || null,
          seats_left: s.stockAvailable,
        })),
      })),
    );
  }

  /** Java answers an unknown station with "no trips", and the model likes to guess codes (NHA for Nha Trang). */
  private async assertStations(...codes: string[]): Promise<void> {
    const { stations } = await this.javaOrderClient.listStations();
    const unknown = codes.filter((c) => !stations?.some((s) => s.code === c));
    if (stations?.length && unknown.length) {
      throw new ToolInputError(
        `Không có ga mã ${unknown.join(', ')}. Các ga: ${stations.map((s) => `${s.code} = ${s.name}`).join(', ')}. Gọi lại với mã đúng.`,
      );
    }
  }

  /** For a day without trains: the closest days that have some, and the date the customer may have meant. */
  private async otherDays(origin: string, destination: string, date: string): Promise<string> {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    let days: { date: string; price: number }[];
    try {
      const months = await Promise.all(
        monthsAround(date, today).map((month) => this.javaOrderClient.getPriceCalendar(origin, destination, month)),
      );
      days = months
        .flatMap((m) => m.entries ?? [])
        .map((e) => ({ date: e.date.slice(0, 10), price: Number(e.lowestPrice) }))
        .filter((d) => d.price > 0 && d.date >= today);
    } catch {
      return ''; // only a hint
    }
    if (!days.length) return 'Các tháng quanh ngày này cũng không có chuyến.';
    const gap = (d: string) => Math.abs(Date.parse(d) - Date.parse(date));
    const nearest = [...days]
      .sort((a, b) => gap(a.date) - gap(b.date))
      .slice(0, 3)
      .sort((a, b) => a.date.localeCompare(b.date));
    const show = (d: { date: string; price: number }) => `${d.date} (giá thấp nhất ${d.price}đ)`;
    const [year, month, day] = date.split('-');
    const swapped = day === month ? undefined : days.find((d) => d.date === `${year}-${day}-${month}`);
    return (
      `Các ngày gần nhất có chuyến: ${nearest.map(show).join(', ')}.` +
      (swapped ? ` Nếu khách viết nhầm thứ tự ngày và tháng thì ngày ${show(swapped)} có chuyến.` : '')
    );
  }

  private async priceCalendar(origin: string, destination: string, month: string): Promise<string> {
    const { entries } = await this.javaOrderClient.getPriceCalendar(origin, destination, month);
    const days = (entries ?? []).filter((e) => e.lowestPrice > 0);
    if (!days.length) {
      await this.assertStations(origin, destination);
      return `Không có chuyến ${origin} → ${destination} trong tháng ${month}.`;
    }
    return JSON.stringify(days.map((e) => ({ date: e.date, lowest_price: e.lowestPrice })));
  }

  private async listPromotions(): Promise<string> {
    const { promotions } = await this.javaOrderClient.listPromotions();
    if (!promotions?.length) return 'Hiện không có chương trình khuyến mãi nào đang chạy hoặc sắp mở.';
    return JSON.stringify(
      promotions.map((p) => ({
        name: p.name,
        kind: p.kind,
        description: p.description || null,
        discount_percent: p.discountPercent,
        starts_at: p.startsAt,
        ends_at: p.endsAt,
        tickets_left: p.maxTickets ? Math.max(0, p.maxTickets - p.ticketsSold) : null, // null = no limit
        trips_total: p.itemCount,
        trips: (p.items ?? []).slice(0, PROMOTION_ITEMS).map((i) => ({
          train: i.trainName,
          departure: i.departureTime,
          from: `${i.originName} (${i.originCode})`,
          to: `${i.destinationName} (${i.destinationCode})`,
          seat_class: i.seatClass,
          regular_price: i.regularPrice,
          sale_price: i.salePrice,
        })),
      })),
    );
  }

  private async myOrders(user: AuthenticatedUser, limit: number): Promise<string> {
    const { orders } = await this.javaOrderClient.listUserOrders(user.sub, 3, limit);
    if (!orders?.length) return 'Khách chưa có đơn hàng nào trong 3 tháng gần đây.';
    return JSON.stringify(orders.map(summary));
  }

  private async getOrder(user: AuthenticatedUser, orderNumber: string): Promise<string> {
    let order: OrderDetailWire;
    try {
      order = await this.javaOrderClient.getOrder(orderNumber);
    } catch {
      throw new ToolInputError(`Không tìm thấy đơn ${orderNumber}.`);
    }
    // Same answer for "not yours" and "does not exist": nothing to learn about other people's orders.
    if (order.userId !== user.sub) throw new ToolInputError(`Không tìm thấy đơn ${orderNumber}.`);
    return JSON.stringify({
      ...summary(order),
      delivery: order.shippingStatus || null,
      tracking_code: order.trackingCode || null,
      tickets: (order.passengers ?? []).map((p) => ({
        passenger: p.passengerName,
        from: p.departureStation,
        to: p.arrivalStation,
        departure: p.departureTime,
        seat_class: p.seatClass,
        seat: p.seatNumber,
        price: p.ticketPrice,
      })),
    });
  }
}

function signedIn(user: AuthenticatedUser | undefined): AuthenticatedUser {
  if (!user) throw new ToolInputError('Khách chưa đăng nhập nên không xem được đơn hàng. Mời khách đăng nhập rồi hỏi lại.');
  return user;
}

function summary(order: OrderDetailWire) {
  return {
    order_number: order.orderNumber,
    status: order.status,
    tickets: order.quantity,
    total: order.totalAmount,
    ordered_at: order.orderDate,
    payment_method: order.paymentMethod || null,
    payment_status: order.paymentStatus || null,
    payment_deadline: order.status === 'CREATED' ? order.paymentDeadline : null,
  };
}

function text(input: Record<string, unknown>, key: string, max: number): string {
  const value = input[key];
  if (typeof value !== 'string' || !value.trim()) throw new ToolInputError(`${key} is required`);
  return value.trim().slice(0, max);
}

function code(input: Record<string, unknown>, key: string): string {
  const value = text(input, key, 8).toUpperCase();
  if (!STATION_CODE.test(value)) throw new ToolInputError(`${key} must be a station code like SGN; call list_stations`);
  return value;
}

function matching(input: Record<string, unknown>, key: string, pattern: RegExp): string {
  const value = text(input, key, 10);
  if (!pattern.test(value)) throw new ToolInputError(`${key} has the wrong format`);
  return value;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? Math.trunc(value) : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
