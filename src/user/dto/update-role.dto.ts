import { IsEnum } from 'class-validator';
import { Role } from '../../auth/enums/role.enum.js';
import { V } from '../../i18n/validation.js';

export class UpdateRoleDto {
    @IsEnum(Role, V)
    role: Role;
}
