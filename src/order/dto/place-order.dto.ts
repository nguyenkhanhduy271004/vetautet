import { Type } from 'class-transformer';
import { ArrayMinSize, IsIn, IsInt, IsNotEmpty, IsOptional, Min, ValidateNested } from 'class-validator';
import { PassengerDto } from './passenger.dto.js';

export class PlaceOrderDto {
  @IsInt()
  ticketItemId: number;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsNotEmpty()
  idempotencyKey: string;

  @IsIn(['CASH', 'VNPAY', 'MOMO', 'CREDIT_CARD'])
  paymentMethod: string;

  @IsIn(['E_TICKET', 'POSTAL'])
  deliveryMethod: string;

  @IsNotEmpty()
  recipientName: string;

  @IsNotEmpty()
  recipientContact: string;

  @IsOptional()
  terminalId?: string;

  @IsOptional()
  orderNotes?: string;

  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PassengerDto)
  passengers: PassengerDto[];
}
