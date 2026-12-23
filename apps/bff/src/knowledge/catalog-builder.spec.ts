import { describe, expect, it } from 'vitest';
import { buildCatalog } from './catalog-builder.js';

const stations = [
  { id: 1, code: 'SGN', name: 'Sài Gòn', region: 'Miền Nam' },
  { id: 2, code: 'HAN', name: 'Hà Nội', region: 'Miền Bắc' },
];
const trip = (tripId: number, date: string, price: number, stock = 10) => ({
  tripId,
  trainName: 'SE1',
  departureTime: `${date}T19:00:00`,
  arrivalTime: `2027-02-0${Number(date.slice(9)) + 1}T09:30:00`,
  originCode: 'SGN',
  originName: 'Sài Gòn',
  destinationCode: 'HAN',
  destinationName: 'Hà Nội',
  seatClasses: [{ ticketItemId: tripId, seatClass: 'Ngồi mềm', priceOriginal: price, priceFlash: price - 100_000, stockAvailable: stock }],
  lowestPrice: price,
});

describe('buildCatalog', () => {
  const catalog = buildCatalog('catalog:ticket-network', stations, [trip(1, '2027-02-04', 900_000), trip(2, '2027-02-05', 1_000_000)]);

  it('writes one section for the stations and one per route', () => {
    expect(catalog.chunks.map((c) => c.heading)).toEqual(['Các ga bán vé trực tuyến', 'Tuyến Sài Gòn - Hà Nội (SGN đi HAN)']);
    const route = catalog.chunks[1].content;
    expect(route).toContain('2 chuyến đang mở bán, đi các ngày 04/02 và 05/02/2027');
    expect(route).toContain('tàu SE1 khởi hành 19:00, đến 09:30 hôm sau (khoảng 14 giờ 30 phút)');
    expect(route).toContain('14 giờ 30 phút');
    expect(route).toMatch(/Ngồi mềm: giá thường từ 900\.000 đồng đến 1\.000\.000 đồng, giá khuyến mãi từ 800\.000 đồng/);
  });

  it('leaves seat availability out, so a stock change does not re-ingest', () => {
    const other = buildCatalog('catalog:ticket-network', stations, [trip(1, '2027-02-04', 900_000, 0), trip(2, '2027-02-05', 1_000_000, 3)]);
    expect(other.markdown).toBe(catalog.markdown);
  });

  it('builds the graph from the data, every relation between listed entities', () => {
    const extraction = catalog.extractions.get(catalog.chunks[1].id)!;
    expect(extraction.entities.map((e) => e.name)).toEqual(['Tuyến Sài Gòn - Hà Nội', 'Ga Sài Gòn', 'Ga Hà Nội', 'Tàu SE1', 'Ngồi mềm']);
    const names = new Set(extraction.entities.map((e) => e.name));
    for (const r of extraction.relations) {
      expect(names.has(r.source) && names.has(r.target)).toBe(true);
    }
    expect(extraction.relations[2].description).toBe('Tàu SE1 chạy tuyến Sài Gòn - Hà Nội, khởi hành 19:00, 2 chuyến.');
    expect(extraction.relations.map((r) => r.type)).toEqual(['DEPARTS_FROM', 'ARRIVES_AT', 'RUNS_ON', 'OFFERS']);
  });
});
