import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { ListTripsQueryDto, SaveTripDto } from './dto/trip.dto.js';

/** Timetable and prices (ADMIN only). The rules live in the order service. */
@Roles(Role.ADMIN)
@Controller('admin/trips')
export class AdminTripController {
  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  @Get()
  list(@Query() query: ListTripsQueryDto) {
    return this.javaOrderClient.adminListTrips(query.from, query.to, query.origin ?? '', query.destination ?? '');
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const trip = await this.javaOrderClient.adminGetTrip(id);
    if (!trip.id) throw new NotFoundException('grpc.not_found');
    return trip;
  }

  @Post()
  create(@Body() dto: SaveTripDto) {
    return this.save(0, dto);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveTripDto) {
    return this.save(id, dto);
  }

  /** Stops the sale for good and refunds every order in full, in the background. */
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.javaOrderClient.adminCancelTrip(id);
  }

  private save(id: number, dto: SaveTripDto) {
    return this.javaOrderClient.adminSaveTrip({
      ...dto,
      id,
      days: dto.days ?? 1,
      seatClasses: dto.seatClasses.map((c) => ({ ...c, ticketItemId: c.ticketItemId ?? 0 })),
    });
  }
}
