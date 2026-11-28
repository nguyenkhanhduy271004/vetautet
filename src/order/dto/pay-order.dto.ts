import { IsIn } from 'class-validator';

export class PayOrderDto {
  @IsIn(['CASH', 'VNPAY', 'MOMO', 'CREDIT_CARD'])
  paymentMethod: string;
}
