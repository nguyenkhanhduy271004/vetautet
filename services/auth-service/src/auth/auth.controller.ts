import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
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
}
