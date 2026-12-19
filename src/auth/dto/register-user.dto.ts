import { IsEmail, IsNotEmpty, MinLength, ValidateIf } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class RegisterUserDto {
    @IsNotEmpty(V)
    username: string;

    @MinLength(8, V)
    password: string;

    @ValidateIf((dto) => dto.email !== undefined && dto.email !== null && dto.email !== '')
    @IsEmail({}, V)
    email?: string;
}
