import { Controller, Get, Logger } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';

/** Everything the web and mobile home screens need, in one round trip. */
@Public()
@Controller('home')
export class HomeController {
  private readonly logger = new Logger(HomeController.name);

  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  @Get()
  async home() {
    const [{ stations }, promotions] = await Promise.all([
      this.javaOrderClient.listStations(),
      // Searching must work without the promotions, so their failure is not the screen's failure.
      this.javaOrderClient.listPromotions().then(
        (response) => response.promotions,
        (error: unknown) => {
          this.logger.warn(`Promotions unavailable: ${error instanceof Error ? error.message : String(error)}`);
          return [];
        },
      ),
    ]);
    return { stations, promotions };
  }
}
