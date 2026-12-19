import { Type } from 'class-transformer';
import { ArrayMinSize, IsIn, IsInt, IsNotEmpty, IsOptional, Min, ValidateNested } from 'class-validator';
import { V } from '../../i18n/validation.js';
import { PassengerDto } from './passenger.dto.js';

export class PlaceOrderDto {
  @IsInt(V)
  ticketItemId: number;

  @IsInt(V)
  @Min(1, V)
  quantity: number;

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
