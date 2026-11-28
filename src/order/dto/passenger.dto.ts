import { IsNotEmpty, IsOptional } from 'class-validator';

export class PassengerDto {
  @IsNotEmpty()
  passengerName: string;

  @IsNotEmpty()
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
