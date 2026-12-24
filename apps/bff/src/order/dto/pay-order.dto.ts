import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class PayOrderDto {
  @IsIn(['CASH', 'VNPAY', 'MOMO', 'CREDIT_CARD'], V)
  paymentMethod: string;

  /** Page of the web or mobile app to come back to when the method is paid on the provider's own page. */
  @IsOptional()
  @IsString(V)
  @MaxLength(500, V)
  returnUrl?: string;
}
