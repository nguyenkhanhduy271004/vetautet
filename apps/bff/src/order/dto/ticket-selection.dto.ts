import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { V, VEach } from '../../i18n/validation.js';

const MAX_TICKETS = 20;

/** Tickets are named by their position within the order, from 1, like in their QR codes. */
export class TicketSelectionQueryDto {
  /** "1,3"; missing = all tickets that are left. */
  @IsOptional()
  @Transform(({ value }) => String(value).split(',').filter(Boolean).map(Number))
  @IsArray(V)
  @ArrayMaxSize(MAX_TICKETS, V)
  @IsInt(VEach)
  tickets?: number[];
}

export class ExchangeQuoteQueryDto extends TicketSelectionQueryDto {
  @Type(() => Number)
  @IsInt(V)
  @Min(1, V)
  ticketItemId: number;
}

export class ExchangeTicketsDto {
  @IsArray(V)
  @ArrayMaxSize(MAX_TICKETS, V)
  @IsInt(VEach)
  tickets: number[];

  /** The seat class of the new train. */
  @IsInt(V)
  @Min(1, V)
  ticketItemId: number;

  /** One per ticket; missing = assigned. */
  @IsOptional()
  @IsArray(V)
  @ArrayMaxSize(MAX_TICKETS, V)
  @IsString(VEach)
  seatNumbers?: string[];

  /** What the quote said it costs: a higher amount is refused instead of charged. */
  @IsInt(V)
  @Min(0, V)
  @Max(1_000_000_000, V)
  expectedTotal: number;

  @IsNotEmpty(V)
  idempotencyKey: string;
}
