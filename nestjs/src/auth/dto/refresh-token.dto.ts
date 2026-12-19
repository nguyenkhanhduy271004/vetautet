import { IsNotEmpty } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class RefreshTokenDto {
    @IsNotEmpty(V)
    refreshToken: string;
}
