import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { V } from '../../i18n/validation.js';

/** Vietnam local time, as the order service stores it. */
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATION = /^[A-Z]{2,10}$/;
const MAX_PRICE = 100_000_000;

export class ListTripsQueryDto {
  @Matches(DATE, V)
  from: string;

  @Matches(DATE, V)
  to: string;

  @IsOptional()
  @Matches(STATION, V)
  origin?: string;

  @IsOptional()
  @Matches(STATION, V)
  destination?: string;
}

export class TripClassDto {
  /** Missing for a class of a new trip. */
  @IsOptional()
  @IsInt(V)
  ticketItemId?: number;

  @IsString(V)
  @MinLength(1, V)
  @MaxLength(20, V)
  seatClass: string;

  @IsInt(V)
  @Min(1, V)
  @Max(200, V)
  seatsTotal: number;

  @IsInt(V)
  @Min(1000, V)
  @Max(MAX_PRICE, V)
  priceOriginal: number;

  @IsInt(V)
  @Min(1000, V)
  @Max(MAX_PRICE, V)
  price: number;
}

export class SaveTripDto {
  @Matches(STATION, V)
  originCode: string;

  @Matches(STATION, V)
  destinationCode: string;

  @IsString(V)
  @MinLength(1, V)
  @MaxLength(20, V)
  trainName: string;

  @Matches(LOCAL_DATE_TIME, V)
  departureTime: string;

  @Matches(LOCAL_DATE_TIME, V)
  arrivalTime: string;

  /** How many days in a row a new train runs. */
  @IsOptional()
  @IsInt(V)
  @Min(1, V)
  @Max(60, V)
  days?: number;

  @ArrayMinSize(1, V)
  @ArrayMaxSize(6, V)
  @ValidateNested({ ...V, each: true })
  @Type(() => TripClassDto)
  seatClasses: TripClassDto[];
}
