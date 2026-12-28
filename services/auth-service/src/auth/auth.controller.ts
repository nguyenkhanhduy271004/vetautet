import { Controller, UseGuards } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { AdminTokenGuard } from '../grpc/admin-token.guard.js';
import { AuthService } from './auth.service.js';

const SERVICE = 'AuthService';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @GrpcMethod(SERVICE, 'Register')
  register({ username, password, email }: { username: string; password: string; email: string }) {
    return this.auth.register(username, password, email || null);
  }

  @GrpcMethod(SERVICE, 'Login')
  login({ username, password }: { username: string; password: string }) {
    return this.auth.login(username, password);
  }

  @GrpcMethod(SERVICE, 'Refresh')
  refresh({ refreshToken }: { refreshToken: string }) {
    return this.auth.refresh(refreshToken);
  }

  @GrpcMethod(SERVICE, 'Logout')
  async logout({ refreshToken }: { refreshToken: string }) {
    await this.auth.logout(refreshToken);
    return {};
  }

  @UseGuards(AdminTokenGuard)
  @GrpcMethod(SERVICE, 'RequestPasswordReset')
  requestPasswordReset({ username }: { username: string }) {
    return this.auth.requestPasswordReset(username);
  }

  @GrpcMethod(SERVICE, 'ResetPassword')
  async resetPassword({ token, newPassword }: { token: string; newPassword: string }) {
    await this.auth.resetPassword(token, newPassword);
    return {};
  }

  @GrpcMethod(SERVICE, 'ChangePassword')
  changePassword({ userId, currentPassword, newPassword }: { userId: number; currentPassword: string; newPassword: string }) {
    return this.auth.changePassword(userId, currentPassword, newPassword);
  }
}
