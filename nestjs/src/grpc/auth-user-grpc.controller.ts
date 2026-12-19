import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { UserService } from '../user/user.service.js';
import type {
  GetUserByIdRequestWire,
  GetUsersByIdsRequestWire,
  GetUsersByIdsResponseWire,
  UserInfoWire,
} from './interfaces/auth.interface.js';

// Server side of auth.proto: Java calls this to resolve/verify a userId before committing an order.
@Controller()
export class AuthUserGrpcController {
  constructor(private readonly userService: UserService) {}

  @GrpcMethod('AuthUserService', 'GetUserById')
  async getUserById(data: GetUserByIdRequestWire): Promise<UserInfoWire> {
    try {
      const user = await this.userService.findById(data.userId);
      return {
        id: user.id,
        username: user.username,
        email: user.email ?? '',
        role: user.role,
        found: true,
        active: user.isActive,
      };
    } catch {
      return { id: data.userId, username: '', email: '', role: '', found: false, active: false };
    }
  }

  @GrpcMethod('AuthUserService', 'GetUsersByIds')
  async getUsersByIds(data: GetUsersByIdsRequestWire): Promise<GetUsersByIdsResponseWire> {
    const users = await Promise.all(data.userIds.map((userId) => this.getUserById({ userId })));
    return { users };
  }
}
