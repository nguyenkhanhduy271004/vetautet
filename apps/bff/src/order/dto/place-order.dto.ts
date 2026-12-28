import { Type } from 'class-transformer';
import { ArrayMinSize, IsIn, IsInt, IsNotEmpty, IsOptional, Matches, Min, ValidateNested } from 'class-validator';
import { V } from '../../i18n/validation.js';
import { PassengerDto } from './passenger.dto.js';

const ORDER_NUMBER = /^ORD\d{18}$/;

export class PlaceOrderDto {
  @IsInt(V)
  ticketItemId: number;

  @IsInt(V)
  @Min(1, V)
  quantity: number;

  /** The price per ticket the customer saw: a higher one is refused instead of charged. */
  @IsOptional()
  @IsInt(V)
  @Min(0, V)
  expectedUnitPrice?: number;

  /** The same for the whole order, concessions included. */
  @IsOptional()
  @IsInt(V)
  @Min(0, V)
  expectedTotal?: number;

  /** The unpaid order of the way out, when this is the way back. */
  @IsOptional()
  @Matches(ORDER_NUMBER, V)
  pairedWith?: string;

  @IsNotEmpty(V)
  idempotencyKey: string;

  @IsIn(['CASH', 'VNPAY', 'MOMO', 'CREDIT_CARD'], V)
  paymentMethod: string;

  @IsIn(['E_TICKET', 'POSTAL'], V)
  deliveryMethod: string;

  @IsNotEmpty(V)
  recipientName: string;

  @IsNotEmpty(V)
  recipientContact: string;

  @IsOptional()
  terminalId?: string;

  @IsOptional()
  orderNotes?: string;

  @ArrayMinSize(1, V)
  @ValidateNested({ ...V, each: true })
  @Type(() => PassengerDto)
  passengers: PassengerDto[];
}
