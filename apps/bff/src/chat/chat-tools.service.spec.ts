import { describe, expect, it, vi } from 'vitest';
import type { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { KnowledgeService } from '../knowledge/knowledge.service.js';
import { ChatToolsService, ToolInputError } from './chat-tools.service.js';

const user = { sub: 7, username: 'an', role: 'USER' };
const order = (userId: number) => ({
  orderNumber: 'ORD1',
  userId,
  quantity: 1,
  totalAmount: '950000',
  status: 'COMPLETED',
  orderDate: '2026-12-20T10:00:00',
  paymentDeadline: '',
  paymentMethod: 'MOMO',
  paymentStatus: 'PAID',
  shippingStatus: '',
  trackingCode: '',
  passengers: [{ passengerName: 'An', departureStation: 'SGN', arrivalStation: 'HAN', departureTime: '', seatClass: '', seatNumber: '', ticketPrice: '950000' }],
});

function setup() {
  const java = {
    getOrder: vi.fn(),
    listUserOrders: vi.fn(async () => ({ orders: [order(7)] })),
    listPromotions: vi.fn(async () => ({ promotions: [] as unknown[] })),
    searchTrips: vi.fn(async () => ({ trips: [] })),
    listStations: vi.fn(async () => ({ stations: [{ code: 'SGN', name: 'Sài Gòn' }, { code: 'HAN', name: 'Hà Nội' }, { code: 'NTR', name: 'Nha Trang' }] })),
    getPriceCalendar: vi.fn(async (_origin: string, _destination: string, month: string) => ({
      entries: month === '2099-02' ? ['05', '13', '14'].map((d) => ({ date: `2099-02-${d}`, lowestPrice: 855000 })) : [],
    })),
  } as unknown as JavaOrderClientService;
  const knowledge = {
    search: vi.fn(async () => ({
      chunks: [{ sourceTitle: 'Đổi trả vé', heading: 'Phí trả vé', content: 'Phí 10%.' }],
      facts: [{ description: 'Dịp Tết phí trả vé 30%.' }],
    })),
  } as unknown as KnowledgeService;
  return { tools: new ChatToolsService(knowledge, java), java, knowledge };
}

describe('ChatToolsService', () => {
  it('formats knowledge passages with their source and the graph facts', async () => {
    const { tools } = setup();
    const text = await tools.run('search_knowledge', { query: 'phí trả vé' }, user);
    expect(text).toBe('[1] Đổi trả vé › Phí trả vé\nPhí 10%.\n\nQuan hệ liên quan trong đồ thị tri thức:\n- Dịp Tết phí trả vé 30%.');
  });

  it("lists only the signed-in user's orders, whatever the input says", async () => {
    const { tools, java } = setup();
    await tools.run('my_orders', { limit: 50, user_id: 1 }, user);
    expect(java.listUserOrders).toHaveBeenCalledWith(7, 3, 10);
  });

  it("answers someone else's order as not found", async () => {
    const { tools, java } = setup();
    vi.mocked(java.getOrder).mockResolvedValueOnce(order(8) as never);
    await expect(tools.run('get_order', { order_number: 'ORD1' }, user)).rejects.toThrow(ToolInputError);
    vi.mocked(java.getOrder).mockResolvedValueOnce(order(7) as never);
    expect(JSON.parse(await tools.run('get_order', { order_number: 'ORD1' }, user))).toMatchObject({ order_number: 'ORD1', tickets: [{ passenger: 'An' }] });
  });

  it('gives a guest trips and policies but no orders', async () => {
    const { tools, java } = setup();
    await expect(tools.run('my_orders', {}, undefined)).rejects.toThrow(ToolInputError);
    await expect(tools.run('get_order', { order_number: 'ORD1' }, undefined)).rejects.toThrow(ToolInputError);
    expect(java.listUserOrders).not.toHaveBeenCalled();
    expect(java.getOrder).not.toHaveBeenCalled();
    expect(await tools.run('search_knowledge', { query: 'phí trả vé' }, undefined)).toContain('Phí 10%');
  });

  it('tells a guest which promotions are on, capping the trips and the tickets left', async () => {
    const { tools, java } = setup();
    expect(await tools.run('list_promotions', {}, undefined)).toContain('không có chương trình');

    const item = { trainName: 'SE7', originName: 'Hà Nội', originCode: 'HAN', destinationName: 'Sài Gòn', destinationCode: 'SGN', regularPrice: 855000, salePrice: 769000 };
    const promotion = { name: 'Cuối tuần', discountPercent: 10, itemCount: 40, items: Array(40).fill(item), maxTickets: 5, ticketsSold: 6 };
    vi.mocked(java.listPromotions).mockResolvedValue({ promotions: [promotion, { ...promotion, maxTickets: 0 }] } as never);
    const [limited, unlimited] = JSON.parse(await tools.run('list_promotions', {}, undefined));
    expect(limited).toMatchObject({ name: 'Cuối tuần', discount_percent: 10, tickets_left: 0, trips_total: 40 });
    expect(limited.trips).toHaveLength(15);
    expect(limited.trips[0]).toMatchObject({ from: 'Hà Nội (HAN)', sale_price: 769000 });
    expect(unlimited.tickets_left).toBeNull();
  });

  it('rejects malformed station codes and dates before calling Java', async () => {
    const { tools, java } = setup();
    await expect(tools.run('search_trips', { origin_code: 'Sài Gòn', destination_code: 'HAN', date: '2027-02-04' }, user)).rejects.toThrow(/list_stations/);
    await expect(tools.run('search_trips', { origin_code: 'sgn', destination_code: 'HAN', date: '04/02/2027' }, user)).rejects.toThrow(/date/);
    expect(java.searchTrips).not.toHaveBeenCalled();
    expect(await tools.run('search_trips', { origin_code: 'sgn', destination_code: 'han', date: '2027-02-04' }, user)).toContain('Không có chuyến SGN → HAN');
  });

  it('corrects a guessed station code instead of reporting no trains', async () => {
    const { tools } = setup();
    await expect(tools.run('search_trips', { origin_code: 'SGN', destination_code: 'NHA', date: '2099-05-02' }, undefined)).rejects.toThrow(/NHA.*NTR = Nha Trang/);
    await expect(tools.run('price_calendar', { origin_code: 'SGN', destination_code: 'NHA', month: '2099-05' }, undefined)).rejects.toThrow(/NTR = Nha Trang/);
  });

  it('suggests the closest days, and the date with day and month swapped, when a day has no trains', async () => {
    const { tools, java } = setup();
    const search = () => tools.run('search_trips', { origin_code: 'SGN', destination_code: 'HAN', date: '2099-05-02' }, undefined);
    const text = await search();
    expect(text).toContain('gần nhất có chuyến: 2099-02-05 (giá thấp nhất 855000đ), 2099-02-13');
    expect(text).toMatch(/viết nhầm.*2099-02-05/);

    vi.mocked(java.getPriceCalendar).mockRejectedValue(new Error('down'));
    expect(await search()).toBe('Không có chuyến SGN → HAN ngày 2099-05-02.');
  });
});
