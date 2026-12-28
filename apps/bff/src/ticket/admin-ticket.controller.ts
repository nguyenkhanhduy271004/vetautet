import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { Locale } from '../i18n/i18n.constants.js';
import { I18nService } from '../i18n/i18n.service.js';
import { Lang } from '../i18n/lang.decorator.js';
import { V } from '../i18n/validation.js';
import { TicketCodeService } from './ticket-code.service.js';

export class CheckInDto {
  @IsNotEmpty(V)
  @IsString(V)
  code: string;
}

/** For staff at the gate: may this QR code travel, and whose is it? */
@Roles(Role.ADMIN, Role.STAFF)
@Controller('admin/tickets')
export class AdminTicketController {
  constructor(
    private readonly codes: TicketCodeService,
    private readonly orders: JavaOrderClientService,
    private readonly i18n: I18nService,
  ) {}

  /** Only looks; the ticket stays unused. */
  @Get('verify')
  verify(@Query('code') code = '', @Lang() locale: Locale) {
    return this.check(code, false, locale);
  }

  /** Lets the passenger board. Works once per ticket: the second scan says when it was used. */
  @Post('check-in')
  @HttpCode(200)
  checkIn(@Body() { code }: CheckInDto, @Lang() locale: Locale) {
    return this.check(code, true, locale);
  }

  private async check(code: string, markUsed: boolean, locale: Locale) {
    const ticket = this.codes.read(code.trim());
    const result = ticket ? await this.orders.adminCheckTicket(ticket.orderNumber, ticket.passenger, markUsed) : null;
    const reason = result ? result.failureCode : 'FORGED';
    return {
      valid: !reason,
      reason,
      message: reason ? this.i18n.t(`ticket.check.${reason}`, locale) : '',
      orderNumber: ticket?.orderNumber ?? '',
      orderStatus: result?.orderStatus || null,
      trainName: result?.trainName ?? '',
      usedAt: result?.usedAt ?? '',
      passenger: result?.passenger ?? null,
    };
  }
}
