import type {
  StationInfoWire,
  TripSearchResultWire,
} from '../grpc/interfaces/order.interface.js';
import { chunkMarkdown } from './chunker.js';
import type { Chunk, ChunkExtraction, ExtractedEntity, ExtractedRelation } from './knowledge.types.js';

export interface CatalogDocument {
  title: string;
  markdown: string;
  chunks: Chunk[];
  /** Extraction per chunk id, built from the data itself: the catalog never needs Claude. */
  extractions: Map<string, ChunkExtraction>;
}

const vnd = new Intl.NumberFormat('vi-VN');

/**
 * Renders the ticket network (stations, routes, trains, timetable, seat classes, price ranges) as a
 * markdown document plus its graph. Seat availability is deliberately left out: it changes by the
 * second, so the chatbot reads it live from Java instead of from a snapshot.
 */
export function buildCatalog(sourceId: string, stations: StationInfoWire[], trips: TripSearchResultWire[]): CatalogDocument {
  const title = 'Mạng lưới tuyến và lịch chạy tàu';
  const sections: string[] = [`# ${title}`];
  const extractionsByHeading = new Map<string, ChunkExtraction>();

  const stationName = new Map(stations.map((s) => [s.code, s.name]));
  const stationEntity = (code: string): ExtractedEntity => ({
    name: `Ga ${stationName.get(code) ?? code}`,
    type: 'STATION',
    description: `Ga ${stationName.get(code) ?? code}, mã ${code}${regionOf(stations, code)}.`,
  });

  // Stations.
  const stationsHeading = 'Các ga bán vé trực tuyến';
  sections.push(
    `## ${stationsHeading}\n\nHệ thống bán vé trực tuyến cho ${stations.length} ga: ` +
      stations.map((s) => `${s.name} (mã ${s.code}${s.region ? `, ${s.region}` : ''})`).join(', ') +
      '.',
  );
  extractionsByHeading.set(stationsHeading, {
    entities: stations.map((s) => stationEntity(s.code)),
    relations: [],
  });

  // Routes: one section per origin -> destination that has trips.
  const byRoute = new Map<string, TripSearchResultWire[]>();
  for (const trip of trips) {
    const key = `${trip.originCode}>${trip.destinationCode}`;
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key)!.push(trip);
  }

  for (const routeTrips of [...byRoute.values()].sort(byRouteName)) {
    const first = routeTrips[0];
    const routeName = `Tuyến ${first.originName} - ${first.destinationName}`;
    const heading = `${routeName} (${first.originCode} đi ${first.destinationCode})`;
    const dates = [...new Set(routeTrips.map((t) => datePart(t.departureTime)))].sort();
    const trains = new Map<string, TripSearchResultWire[]>();
    for (const trip of routeTrips) {
      if (!trains.has(trip.trainName)) trains.set(trip.trainName, []);
      trains.get(trip.trainName)!.push(trip);
    }
    const classes = new Map<string, { original: number[]; flash: number[] }>();
    for (const trip of routeTrips) {
      for (const option of trip.seatClasses ?? []) {
        if (!classes.has(option.seatClass)) classes.set(option.seatClass, { original: [], flash: [] });
        const prices = classes.get(option.seatClass)!;
        if (option.priceOriginal) prices.original.push(option.priceOriginal);
        if (option.priceFlash) prices.flash.push(option.priceFlash);
      }
    }

    const trainLines = [...trains.entries()].map(([train, list]) => {
      const sample = list[0];
      return `tàu ${train} khởi hành ${timePart(sample.departureTime)}, đến ${arrival(sample.departureTime, sample.arrivalTime)} ` +
        `(khoảng ${duration(sample.departureTime, sample.arrivalTime)})`;
    });
    const classLines = [...classes.entries()].map(([seatClass, p]) => {
      const flash = p.flash.length ? `, giá khuyến mãi từ ${money(Math.min(...p.flash))}` : '';
      return `${seatClass}: giá thường ${range(p.original)}${flash}`;
    });

    sections.push(
      `## ${heading}\n\n` +
        `${routeName} có ${routeTrips.length} chuyến đang mở bán, đi các ngày ${dateList(dates)}. ` +
        `Lịch chạy: ${trainLines.join('; ')}. ` +
        (classLines.length ? `Hạng ghế và giá vé: ${classLines.join('; ')}. ` : '') +
        'Số chỗ còn trống thay đổi liên tục, cần tra trực tiếp theo ngày và chuyến cụ thể.',
    );

    const route: ExtractedEntity = {
      name: routeName,
      type: 'ROUTE',
      description: `${routeName}: ${routeTrips.length} chuyến, các ngày ${dateList(dates)}.`,
    };
    const origin = stationEntity(first.originCode);
    const destination = stationEntity(first.destinationCode);
    const entities: ExtractedEntity[] = [route, origin, destination];
    const relations: ExtractedRelation[] = [
      { source: route.name, target: origin.name, type: 'DEPARTS_FROM', description: `${routeName} khởi hành từ ${origin.name}.` },
      { source: route.name, target: destination.name, type: 'ARRIVES_AT', description: `${routeName} đến ${destination.name}.` },
    ];
    for (const [train, list] of trains) {
      const name = `Tàu ${train}`;
      entities.push({ name, type: 'TRAIN', description: `Tàu ${train} chạy ${lowerFirst(routeName)}.` });
      relations.push({
        source: name,
        target: route.name,
        type: 'RUNS_ON',
        description: `Tàu ${train} chạy ${lowerFirst(routeName)}, khởi hành ${timePart(list[0].departureTime)}, ${list.length} chuyến.`,
      });
    }
    for (const [seatClass, p] of classes) {
      entities.push({ name: seatClass, type: 'SEAT_CLASS', description: `Hạng ghế ${seatClass}.` });
      relations.push({
        source: route.name,
        target: seatClass,
        type: 'OFFERS',
        description: `${routeName} bán hạng ${seatClass}, giá thường ${range(p.original)}.`,
      });
    }
    extractionsByHeading.set(heading, { entities: dedupe(entities), relations });
  }

  const markdown = sections.join('\n\n') + '\n';
  const { chunks } = chunkMarkdown(sourceId, markdown);
  const extractions = new Map<string, ChunkExtraction>();
  for (const chunk of chunks) {
    const extraction = extractionsByHeading.get(chunk.heading);
    if (extraction) extractions.set(chunk.id, extraction);
  }
  return { title, markdown, chunks, extractions };
}

function regionOf(stations: StationInfoWire[], code: string): string {
  const region = stations.find((s) => s.code === code)?.region;
  return region ? `, ${region}` : '';
}

function byRouteName(a: TripSearchResultWire[], b: TripSearchResultWire[]): number {
  return `${a[0].originName}${a[0].destinationName}`.localeCompare(`${b[0].originName}${b[0].destinationName}`, 'vi');
}

function dedupe(entities: ExtractedEntity[]): ExtractedEntity[] {
  const seen = new Set<string>();
  return entities.filter((e) => (seen.has(e.name) ? false : (seen.add(e.name), true)));
}

/** Java sends "yyyy-MM-ddTHH:mm[:ss]" (or a space instead of T). */
function datePart(dateTime: string): string {
  return dateTime.slice(0, 10);
}

function timePart(dateTime: string): string {
  return /(\d{2}:\d{2})/.exec(dateTime)?.[1] ?? dateTime;
}

/** "Tuyến Sài Gòn - Hà Nội" -> "tuyến Sài Gòn - Hà Nội": mid-sentence, station names keep their capitals. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Arrival time, with the day it lands on when that is not the departure day. */
function arrival(from: string, to: string): string {
  const days = Math.round((Date.parse(datePart(to)) - Date.parse(datePart(from))) / 86_400_000);
  if (!Number.isFinite(days) || days <= 0) return timePart(to);
  return days === 1 ? `${timePart(to)} hôm sau` : `${timePart(to)} sau ${days} ngày`;
}

function duration(from: string, to: string): string {
  const minutes = Math.round((Date.parse(to.replace(' ', 'T')) - Date.parse(from.replace(' ', 'T'))) / 60_000);
  if (!Number.isFinite(minutes) || minutes <= 0) return 'không rõ thời gian';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

function money(value: number): string {
  return `${vnd.format(value)} đồng`;
}

function range(values: number[]): string {
  if (!values.length) return 'chưa có giá';
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? money(min) : `từ ${money(min)} đến ${money(max)}`;
}

/** "04/02, 05/02 và 06/02/2027": readable and keeps every date searchable. */
function dateList(dates: string[]): string {
  const shown = dates.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`);
  const year = dates.length ? dates[dates.length - 1].slice(0, 4) : '';
  if (shown.length <= 1) return `${shown[0] ?? ''}/${year}`;
  return `${shown.slice(0, -1).join(', ')} và ${shown[shown.length - 1]}/${year}`;
}
