import { ArrayMaxSize, IsArray, IsInt, IsOptional, Matches } from 'class-validator';
import { V, VEach } from '../../i18n/validation.js';

export class CancelOrderDto {
  /** The refund the customer was shown and agreed to, as the quote returned it. */
  @Matches(/^\d{1,13}(\.\d{1,2})?$/, V)
  expectedRefund: string;

  /** Positions within the order, from 1; missing = all tickets that are left. */
  @IsOptional()
  @IsArray(V)
  @ArrayMaxSize(20, V)
  @IsInt(VEach)
  tickets?: number[];
}
