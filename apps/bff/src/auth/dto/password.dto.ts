import { IsNotEmpty, MinLength } from 'class-validator';
import { V } from '../../i18n/validation.js';

export class ForgotPasswordDto {
  @IsNotEmpty(V)
  username: string;
}

export class ResetPasswordDto {
  @IsNotEmpty(V)
  token: string;

  @MinLength(8, V)
  newPassword: string;
}

export class ChangePasswordDto {
  @IsNotEmpty(V)
  currentPassword: string;

  @MinLength(8, V)
  newPassword: string;
}
