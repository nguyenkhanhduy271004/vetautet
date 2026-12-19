import { IsNotEmpty, IsOptional } from 'class-validator';
import { V } from '../../i18n/validation.js';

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
}
