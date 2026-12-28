import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthClientService } from '../grpc/auth-client.service.js';
import { RateLimit } from '../rate-limit/rate-limit.guard.js';
import { CurrentUser, type AuthenticatedUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { PasswordService } from './password.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthClientService,
    private readonly passwords: PasswordService,
  ) {}

  @Public()
  @RateLimit({ per: 'ip', limit: 20, minutes: 60 })
  @Post('register')
  register(@Body() dto: RegisterUserDto) {
    return this.auth.register(dto.username, dto.password, dto.email);
  }

  @Public()
  @RateLimit({ per: 'username', limit: 10, minutes: 10 }, { per: 'ip', limit: 60, minutes: 10 })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginUserDto) {
    return this.auth.login(dto.username, dto.password);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto) {
    await this.auth.logout(dto.refreshToken);
    return { success: true };
  }

  /** Always succeeds, so it cannot be used to find out who has an account. */
  @Public()
  @RateLimit({ per: 'username', limit: 3, minutes: 15 }, { per: 'ip', limit: 20, minutes: 15 })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.passwords.sendResetLink(dto.username);
    return { success: true };
  }

  @Public()
  @RateLimit({ per: 'ip', limit: 20, minutes: 15 })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.newPassword);
    return { success: true };
  }

  /** The answer is a new session: every earlier one, this device's too, has just ended. */
  @RateLimit({ per: 'user', limit: 5, minutes: 15 })
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.sub, dto.currentPassword, dto.newPassword);
  }
}
