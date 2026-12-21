import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { TripSearchResultWire } from '../grpc/interfaces/order.interface.js';
import { buildCatalog } from './catalog-builder.js';
import { CATALOG_SOURCE_ID } from './knowledge.constants.js';
import { KnowledgeIngestService, type IngestOutcome } from './knowledge-ingest.service.js';
import { KnowledgeRepository } from './knowledge.repository.js';

const CONCURRENCY = 4;

export interface CatalogSyncOutcome {
  routes: number;
  trips: number;
  unchanged: boolean;
  ingest?: IngestOutcome;
}

/**
 * Pulls the ticket network from the Java order service into the knowledge graph. Uses the existing
 * gRPC reads only: the price calendar finds the days that have trips, then one search per day.
 */
@Injectable()
export class CatalogSyncService {
  private readonly logger = new Logger(CatalogSyncService.name);

  constructor(
    private readonly javaOrderClient: JavaOrderClientService,
    private readonly repository: KnowledgeRepository,
    private readonly ingest: KnowledgeIngestService,
    private readonly config: ConfigService,
  ) {}

  async sync(): Promise<CatalogSyncOutcome> {
    const { stations } = await this.javaOrderClient.listStations();
    const months = upcomingMonths(Number(this.config.get('KG_CATALOG_MONTHS', 4)));
    const pairs = stations.flatMap((a) => stations.filter((b) => b.code !== a.code).map((b) => [a.code, b.code] as const));

    // Which (route, day) has trips at all - one calendar call per route and month.
    const days: { origin: string; destination: string; date: string }[] = [];
    await eachLimited(
      pairs.flatMap(([origin, destination]) => months.map((month) => ({ origin, destination, month }))),
      CONCURRENCY,
      async ({ origin, destination, month }) => {
        const { entries } = await this.javaOrderClient.getPriceCalendar(origin, destination, month);
        for (const entry of entries ?? []) {
          if (entry.lowestPrice > 0) days.push({ origin, destination, date: entry.date });
        }
      },
    );

    const trips: TripSearchResultWire[] = [];
    await eachLimited(days, CONCURRENCY, async ({ origin, destination, date }) => {
      const result = await this.javaOrderClient.searchTrips({
        originCode: origin,
        destinationCode: destination,
        date,
        page: 1,
        limit: 100,
        seatClass: '',
        minPrice: 0,
        maxPrice: 0,
        timeOfDay: '',
        sort: '',
      });
      trips.push(...(result.trips ?? []));
    });

    const catalog = buildCatalog(CATALOG_SOURCE_ID, stations, trips);
    const routes = new Set(trips.map((t) => `${t.originCode}>${t.destinationCode}`)).size;

    const existing = await this.repository.getSource(CATALOG_SOURCE_ID);
    if (existing?.content === catalog.markdown && existing.status === 'ready') {
      this.logger.log(`Catalog unchanged (${routes} routes, ${trips.length} trips)`);
      return { routes, trips: trips.length, unchanged: true };
    }

    for (const chunk of catalog.chunks) {
      const extraction = catalog.extractions.get(chunk.id);
      if (extraction) await this.repository.cacheExtraction(chunk.hash, extraction);
    }
    await this.repository.upsertSource(CATALOG_SOURCE_ID, 'catalog', catalog.title, catalog.markdown);
    const ingest = await this.ingest.ingest(CATALOG_SOURCE_ID);
    this.logger.log(`Catalog synced: ${routes} routes, ${trips.length} trips`);
    return { routes, trips: trips.length, unchanged: false, ingest };
  }
}

/** "yyyy-MM" for this month and the next n-1 (Tết trips are sold months ahead). */
export function upcomingMonths(count: number, from = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

async function eachLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}
