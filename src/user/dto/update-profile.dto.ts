import { IsEmail, IsOptional } from 'class-validator';

export class UpdateProfileDto {
    @IsOptional()
    @IsEmail({}, { message: 'Invalid email' })
    email?: string;
}
