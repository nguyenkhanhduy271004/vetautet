import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { PriceCalendarQueryDto, SearchTripsQueryDto, TicketQueryDto } from './dto/catalog-query.dto.js';

/** Public, read-only catalog (tickets, stations, trips): validated queries forwarded to Java. */
@Public()
@Controller()
export class CatalogController {
  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  @Get('tickets')
  listTickets() {
    return this.javaOrderClient.listTickets();
  }

  @Get('tickets/:id')
  getTicket(@Param('id', ParseIntPipe) id: number, @Query() query: TicketQueryDto) {
    return this.javaOrderClient.getTicket(id, query.version);
  }

  @Get('tickets/:id/seats')
  getSeatMap(@Param('id', ParseIntPipe) id: number) {
    return this.javaOrderClient.getSeatMap(id);
  }

  @Get('stations')
  listStations() {
    return this.javaOrderClient.listStations();
  }

  @Get('trips/search')
  searchTrips(@Query() query: SearchTripsQueryDto) {
    return this.javaOrderClient.searchTrips({
      originCode: query.origin ?? '',
      destinationCode: query.destination ?? '',
      date: query.date ?? '',
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      seatClass: query.seatClass ?? '',
      minPrice: query.minPrice ?? 0,
      maxPrice: query.maxPrice ?? 0,
      timeOfDay: query.timeOfDay ?? '',
      sort: query.sort ?? '',
    });
  }

  @Get('trips/search/price-calendar')
  getPriceCalendar(@Query() query: PriceCalendarQueryDto) {
    return this.javaOrderClient.getPriceCalendar(query.origin ?? '', query.destination ?? '', query.month ?? '');
  }

  // Declared after trips/search* so those literal paths win; Java answers NOT_FOUND -> 404.
  @Get('trips/:id')
  getTrip(@Param('id', ParseIntPipe) id: number) {
    return this.javaOrderClient.getTrip(id);
  }
}
