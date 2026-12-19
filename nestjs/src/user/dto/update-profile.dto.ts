import { IsEmail, IsOptional } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class UpdateProfileDto {
    @IsOptional()
    @IsEmail({}, V)
    email?: string;
}
