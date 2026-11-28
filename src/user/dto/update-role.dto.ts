import { IsEnum } from 'class-validator';
import { Role } from '../../auth/enums/role.enum.js';

export class UpdateRoleDto {
    @IsEnum(Role, { message: 'role must be USER or ADMIN' })
    role: Role;
}
