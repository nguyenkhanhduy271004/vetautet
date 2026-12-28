import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { V } from '../i18n/validation.js';
import { SeatWatchService } from './seat-watch.service.js';

export class WatchSeatsDto {
  @IsInt(V)
  @Min(1, V)
  tripId: number;

  @IsInt(V)
  @Min(1, V)
  ticketItemId: number;

  @IsInt(V)
  @Min(1, V)
  @Max(5, V)
  quantity: number;
}

/** Customers waiting for a sold-out seat class; they are told by email. */
@Controller('users/me/seat-watches')
export class SeatWatchController {
  constructor(private readonly watches: SeatWatchService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.watches.list(user.sub);
  }

  @Post()
  @HttpCode(204)
  watch(@CurrentUser() user: AuthenticatedUser, @Body() dto: WatchSeatsDto) {
    return this.watches.watch(user.sub, dto.tripId, dto.ticketItemId, dto.quantity);
  }

  @Delete(':ticketItemId')
  @HttpCode(204)
  unwatch(@CurrentUser() user: AuthenticatedUser, @Param('ticketItemId', ParseIntPipe) ticketItemId: number) {
    return this.watches.unwatch(user.sub, ticketItemId);
  }
}
