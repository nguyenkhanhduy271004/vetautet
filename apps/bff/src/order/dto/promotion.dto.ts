import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { V, VEach } from '../../i18n/validation.js';

export const PROMOTION_KINDS = ['FLASH_SALE', 'SPECIAL_EVENT'] as const;
/** Vietnam local time, as the order service stores it. */
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

export class SavePromotionDto {
  @IsIn(PROMOTION_KINDS, V)
  kind: (typeof PROMOTION_KINDS)[number];

  @IsString(V)
  @MinLength(1, V)
  @MaxLength(80, V)
  name: string;

  @IsOptional()
  @IsString(V)
  @MaxLength(300, V)
  description?: string;

  @IsInt(V)
  @Min(0, V)
  @Max(90, V)
  discountPercent: number;

  @Matches(LOCAL_DATE_TIME, V)
  startsAt: string;

  @Matches(LOCAL_DATE_TIME, V)
  endsAt: string;

  @IsArray(V)
  @ArrayMaxSize(1000, V)
  @IsInt(VEach)
  ticketItemIds: number[];

  /** Tickets sold at the promotion price at most; 0 or missing = no limit. */
  @IsOptional()
  @IsInt(V)
  @Min(0, V)
  @Max(100_000, V)
  maxTickets?: number;
}

export class PublishPromotionDto {
  @IsBoolean(V)
  published: boolean;
}
