import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { V } from '../../i18n/validation.js';

export const TIMES_OF_DAY = ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'] as const;
export const TRIP_SORTS = ['PRICE_ASC', 'PRICE_DESC', 'DEPARTURE_ASC', 'DURATION_ASC'] as const;

export class SearchTripsQueryDto {
  @IsOptional()
  @IsString(V)
  @MaxLength(32, V)
  origin?: string;

  @IsOptional()
  @IsString(V)
  @MaxLength(32, V)
  destination?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, V)
  date?: string;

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

  @IsOptional()
  @IsString(V)
  @MaxLength(32, V)
  seatClass?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(0, V)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(0, V)
  maxPrice?: number;

  @IsOptional()
  @IsIn(TIMES_OF_DAY, V)
  timeOfDay?: (typeof TIMES_OF_DAY)[number];

  @IsOptional()
  @IsIn(TRIP_SORTS, V)
  sort?: (typeof TRIP_SORTS)[number];
}

export class PriceCalendarQueryDto {
  @IsOptional()
  @IsString(V)
  @MaxLength(32, V)
  origin?: string;

  @IsOptional()
  @IsString(V)
  @MaxLength(32, V)
  destination?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, V)
  month?: string;
}

export class TicketQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(0, V)
  version?: number;
}

export class MyOrdersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(1, V)
  @Max(24, V)
  months?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(V)
  @Min(1, V)
  @Max(100, V)
  limit?: number;
}
