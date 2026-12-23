import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { V } from '../../i18n/validation.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const ORDER_STATUSES = [
  'CREATED',
  'PAYMENT_PROCESSING',
  'PAID',
  'INVENTORY_CONFIRMED',
  'SHIPPING_ARRANGED',
  'COMPLETED',
  'CANCELLED',
  'FAILED',
  'EXPIRED',
] as const;

export class AdminOverviewQueryDto {
  @Matches(ISO_DATE, V)
  from: string;

  @Matches(ISO_DATE, V)
  to: string;
}

export class AdminOrdersQueryDto {
  @IsOptional()
  @Matches(ISO_DATE, V)
  from?: string;

  @IsOptional()
  @Matches(ISO_DATE, V)
  to?: string;

  @IsOptional()
  @IsIn(ORDER_STATUSES, V)
  status?: (typeof ORDER_STATUSES)[number];

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean(V)
  attention?: boolean;

  @IsOptional()
  @IsString(V)
  @MaxLength(100, V)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(1, V)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(1, V)
  @Max(100, V)
  limit?: number;
}
