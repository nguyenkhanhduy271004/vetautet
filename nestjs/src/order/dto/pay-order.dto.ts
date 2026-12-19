import { IsIn } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class PayOrderDto {
  @IsIn(['CASH', 'VNPAY', 'MOMO', 'CREDIT_CARD'], V)
  paymentMethod: string;
}
