import { status } from '@grpc/grpc-js';
import { Controller, UseGuards } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { AdminTokenGuard } from '../grpc/admin-token.guard.js';
import { toAccount, toUserInfo, unknownUser } from '../grpc/auth.types.js';
import { rpcError } from '../grpc/rpc-error.js';
import { Role } from './role.enum.js';
import { UserService } from './user.service.js';

const SERVICE = 'AuthUserService';

@Controller()
export class UserController {
  constructor(private readonly users: UserService) {}

  @GrpcMethod(SERVICE, 'GetUserById')
  async getUserById({ userId }: { userId: number }) {
    const [user] = await this.users.findByIds([userId]);
    return user ? toUserInfo(user) : unknownUser(userId);
  }

  @GrpcMethod(SERVICE, 'GetUsersByIds')
  async getUsersByIds({ userIds }: { userIds: number[] }) {
    const found = new Map((await this.users.findByIds(userIds)).map((user) => [user.id, user]));
    return {
      users: userIds.map((id) => {
        const user = found.get(id);
        return user ? toUserInfo(user) : unknownUser(id);
      }),
    };
  }

  @GrpcMethod(SERVICE, 'GetUserByUsername')
  async getUserByUsername({ username }: { username: string }) {
    const user = await this.users.findByUsername(username);
    return user ? toUserInfo(user) : unknownUser(0);
  }

  @GrpcMethod(SERVICE, 'GetAccount')
  async getAccount({ userId }: { userId: number }) {
    return toAccount(await this.users.findById(userId));
  }

  @GrpcMethod(SERVICE, 'UpdateEmail')
  async updateEmail({ userId, email }: { userId: number; email: string }) {
    return toAccount(await this.users.update(userId, { email: email || null }));
  }

  @GrpcMethod(SERVICE, 'UpdateAvatar')
  async updateAvatar({ userId, avatarPath }: { userId: number; avatarPath: string }) {
    return toAccount(await this.users.update(userId, { avatarPath: avatarPath || null }));
  }

  @UseGuards(AdminTokenGuard)
  @GrpcMethod(SERVICE, 'AdminListAccounts')
  async listAccounts() {
    return { accounts: (await this.users.findAll()).map(toAccount) };
  }

  @UseGuards(AdminTokenGuard)
  @GrpcMethod(SERVICE, 'AdminUpdateRole')
  async updateRole({ userId, role }: { userId: number; role: string }) {
    if (!Object.values(Role).includes(role as Role)) throw rpcError(status.INVALID_ARGUMENT, 'grpc.invalid_argument');
    return toAccount(await this.users.update(userId, { role: role as Role }));
  }

  @UseGuards(AdminTokenGuard)
  @GrpcMethod(SERVICE, 'AdminUpdateActive')
  async updateActive({ userId, active }: { userId: number; active: boolean }) {
    return toAccount(await this.users.update(userId, { isActive: active }));
  }
}
