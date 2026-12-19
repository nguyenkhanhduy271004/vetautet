import { IsBoolean } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class UpdateActiveDto {
    @IsBoolean(V)
    isActive: boolean;
}
