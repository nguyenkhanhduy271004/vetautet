import { Metadata, status } from '@grpc/grpc-js';
import { HttpStatus, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom, type Observable } from 'rxjs';
import type { Role } from '../auth/enums/role.enum.js';
import { AppException } from '../i18n/app.exception.js';
import { AUTH_PACKAGE } from './grpc-client.providers.js';
import type { AccountWire, AuthServiceClient, AuthUserServiceClient, PasswordResetTicketWire, SessionWire } from './interfaces/auth.interface.js';

/** An account as the REST API shows it. */
export interface Account {
  id: number;
  username: string;
  email: string | null;
  role: string;
  isActive: boolean;
  avatarPath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: Pick<Account, 'id' | 'username' | 'email' | 'role'>;
}

const HTTP_STATUS: Partial<Record<number, HttpStatus>> = {
  [status.UNAUTHENTICATED]: HttpStatus.UNAUTHORIZED,
  [status.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [status.ALREADY_EXISTS]: HttpStatus.BAD_REQUEST,
  [status.INVALID_ARGUMENT]: HttpStatus.BAD_REQUEST,
  [status.PERMISSION_DENIED]: HttpStatus.FORBIDDEN,
};

/** The only way to accounts: everything about them lives in auth-service. */
@Injectable()
export class AuthClientService implements OnModuleInit {
  private auth: AuthServiceClient;
  private users: AuthUserServiceClient;

  constructor(
    @Inject(AUTH_PACKAGE) private readonly client: ClientGrpc,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.auth = this.client.getService<AuthServiceClient>('AuthService');
    this.users = this.client.getService<AuthUserServiceClient>('AuthUserService');
  }

  async register(username: string, password: string, email?: string): Promise<Session> {
    return toSession(await call(this.auth.register({ username, password, email: email ?? '' }), { username }));
  }

  async login(username: string, password: string): Promise<Session> {
    return toSession(await call(this.auth.login({ username, password })));
  }

  async refresh(refreshToken: string): Promise<Session> {
    return toSession(await call(this.auth.refresh({ refreshToken })));
  }

  async logout(refreshToken: string): Promise<void> {
    await call(this.auth.logout({ refreshToken }));
  }

  requestPasswordReset(username: string): Promise<PasswordResetTicketWire> {
    return call(this.auth.requestPasswordReset({ username }, this.adminMetadata()));
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await call(this.auth.resetPassword({ token, newPassword }));
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<Session> {
    return toSession(await call(this.auth.changePassword({ userId, currentPassword, newPassword })));
  }

  async getAccount(userId: number): Promise<Account> {
    return toAccount(await call(this.users.getAccount({ userId })));
  }

  async updateEmail(userId: number, email: string | null): Promise<Account> {
    return toAccount(await call(this.users.updateEmail({ userId, email: email ?? '' })));
  }

  async updateAvatar(userId: number, avatarPath: string): Promise<Account> {
    return toAccount(await call(this.users.updateAvatar({ userId, avatarPath })));
  }

  async listAccounts(): Promise<Account[]> {
    return (await call(this.users.adminListAccounts({}, this.adminMetadata()))).accounts.map(toAccount);
  }

  async updateRole(userId: number, role: Role): Promise<Account> {
    return toAccount(await call(this.users.adminUpdateRole({ userId, role }, this.adminMetadata())));
  }

  async updateActive(userId: number, active: boolean): Promise<Account> {
    return toAccount(await call(this.users.adminUpdateActive({ userId, active }, this.adminMetadata())));
  }

  /** The id behind a username, or null. */
  async findUserId(username: string): Promise<number | null> {
    const user = await call(this.users.getUserByUsername({ username }));
    return user.found ? user.id : null;
  }

  /** Usernames by id; ids of deleted accounts are absent. */
  async findUsernames(ids: number[]): Promise<Map<number, string>> {
    const userIds = [...new Set(ids)];
    if (userIds.length === 0) return new Map();
    const { users } = await call(this.users.getUsersByIds({ userIds }));
    return new Map(users.filter((user) => user.found).map((user) => [user.id, user.username]));
  }

  private adminMetadata(): Metadata {
    const metadata = new Metadata();
    metadata.set('x-admin-token', this.config.get<string>('VETAUTET_ADMIN_TOKEN', ''));
    return metadata;
  }
}

/** auth-service puts a translation key in the error details; `args` fill that text's placeholders. */
async function call<T>(response: Observable<T>, args?: Record<string, string>): Promise<T> {
  try {
    return await firstValueFrom(response);
  } catch (err) {
    const { code, details } = err as { code?: number; details?: string };
    if (code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED) {
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'auth.unavailable');
    }
    const http = code === undefined ? undefined : HTTP_STATUS[code];
    if (http && details) throw new AppException(http, details, args);
    throw err;
  }
}

function toAccount(wire: AccountWire): Account {
  const { active, ...account } = wire;
  return { ...account, email: wire.email || null, avatarPath: wire.avatarPath || null, isActive: active };
}

function toSession(wire: SessionWire): Session {
  const { id, username, email, role } = toAccount(wire.user);
  return { accessToken: wire.accessToken, refreshToken: wire.refreshToken, user: { id, username, email, role } };
}
