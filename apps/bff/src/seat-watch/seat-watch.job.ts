import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { SeatWatchRepository } from './seat-watch.repository.js';
import { SeatWatchService } from './seat-watch.service.js';

const INTERVAL_MS = 60_000;

/** Looks for free seats once a minute. A failed round, e.g. while Postgres is down, is only skipped. */
@Injectable()
export class SeatWatchJob implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SeatWatchJob.name);
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private schemaReady = false;

  constructor(
    private readonly repository: SeatWatchRepository,
    private readonly watches: SeatWatchService,
  ) {}

  onApplicationBootstrap() {
    void this.run();
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private async run(): Promise<void> {
    try {
      if (!this.schemaReady) {
        await this.repository.ensureSchema();
        this.schemaReady = true;
      }
      await this.watches.notifyWaiting();
    } catch (err) {
      this.logger.error(`Seat watch round failed: ${(err as Error).message}`);
    }
    if (!this.stopped) this.timer = setTimeout(() => void this.run(), INTERVAL_MS);
  }
}
