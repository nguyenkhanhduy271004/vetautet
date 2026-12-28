import { IsIn, IsNotEmpty, IsOptional } from 'class-validator';
import { V } from '../../i18n/validation.js';

/** The order service's PassengerType; it knows the discounts. */
export const PASSENGER_TYPES = ['ADULT', 'CHILD', 'SENIOR', 'STUDENT', 'DISABLED'] as const;

export class PassengerDto {
  @IsNotEmpty(V)
  passengerName: string;

  @IsNotEmpty(V)
  passengerId: string;

  @IsOptional()
  departureStation?: string;

  @IsOptional()
  arrivalStation?: string;

  @IsOptional()
  departureTime?: string;

  @IsOptional()
  seatClass?: string;

  @IsOptional()
  seatNumber?: string;

  @IsOptional()
  @IsIn(PASSENGER_TYPES, V)
  passengerType?: (typeof PASSENGER_TYPES)[number];
}
