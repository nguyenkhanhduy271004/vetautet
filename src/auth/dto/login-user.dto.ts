import { IsNotEmpty } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class LoginUserDto {
    @IsNotEmpty(V)
    username: string;

    @IsNotEmpty(V)
    password: string;
}
