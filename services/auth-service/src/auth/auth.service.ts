import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { type AccountMessage, toAccount } from '../grpc/auth.types.js';
import { rpcError } from '../grpc/rpc-error.js';
import { User } from '../user/user.entity.js';
import { UserService } from '../user/user.service.js';
import { PasswordReset } from './password-reset.entity.js';
import { RefreshToken } from './refresh-token.entity.js';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const RESET_MINUTES = 30;

export interface PasswordResetTicket {
  token: string;
  username: string;
  email: string;
  validMinutes: number;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: AccountMessage;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    @InjectRepository(PasswordReset)
    private readonly passwordResets: Repository<PasswordReset>,
  ) {}

  async register(username: string, password: string, email: string | null): Promise<Session> {
    const user = await this.userService.create(username, password, email);
    return this.issueTokens(user);
  }

  async login(username: string, password: string): Promise<Session> {
    const user = await this.userService.findByUsername(username);
    if (!user || !user.isActive) {
      throw rpcError(status.UNAUTHENTICATED, 'auth.invalid_credentials');
    }
    const isPasswordValid = await this.userService.verifyPassword(user, password);
    if (!isPasswordValid) {
      throw rpcError(status.UNAUTHENTICATED, 'auth.invalid_credentials');
    }
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<Session> {
    const tokenHash = hashToken(refreshToken);
    const stored = await this.refreshTokenRepository.findOne({ where: { tokenHash } });
    if (!stored || stored.revoked || stored.expiresAt.getTime() < Date.now()) {
      throw rpcError(status.UNAUTHENTICATED, 'auth.refresh_invalid');
    }

    // Rotate on every use with a conditional UPDATE: of two concurrent refreshes with the same
    // token only one flips revoked 0 -> 1 (affected = 1); the other loses and gets a 401.
    const { affected } = await this.refreshTokenRepository.update({ id: stored.id, revoked: false }, { revoked: true });
    if (!affected) {
      throw rpcError(status.UNAUTHENTICATED, 'auth.refresh_invalid');
    }

    const user = await this.userService.findById(stored.userId);
    if (!user.isActive) {
      throw rpcError(status.UNAUTHENTICATED, 'auth.user_inactive');
    }

    return this.issueTokens(user);
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);
    await this.refreshTokenRepository.update({ tokenHash }, { revoked: true });
  }

  /** An earlier link stops working once a new one is asked for. */
  async requestPasswordReset(username: string): Promise<PasswordResetTicket> {
    const user = await this.userService.findByUsername(username);
    if (!user?.isActive || !user.email) return { token: '', username: '', email: '', validMinutes: 0 };
    await this.passwordResets.delete({ userId: user.id });
    const token = randomBytes(32).toString('base64url');
    await this.passwordResets.save(
      this.passwordResets.create({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
      }),
    );
    return { token, username: user.username, email: user.email, validMinutes: RESET_MINUTES };
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    this.userService.assertPassword(newPassword); // before the link is used up
    const stored = await this.passwordResets.findOne({ where: { tokenHash: hashToken(token) } });
    if (!stored || stored.used || stored.expiresAt.getTime() < Date.now()) throw resetInvalid();
    // Conditional, like refresh(): two requests with one link change the password once.
    const { affected } = await this.passwordResets.update({ id: stored.id, used: false }, { used: true });
    if (!affected) throw resetInvalid();
    const user = await this.userService.findById(stored.userId);
    if (!user.isActive) throw resetInvalid();
    await this.replacePassword(user, newPassword);
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<Session> {
    const user = await this.userService.findById(userId);
    if (!user.isActive) throw rpcError(status.UNAUTHENTICATED, 'auth.user_inactive');
    if (!(await this.userService.verifyPassword(user, currentPassword))) {
      // Not UNAUTHENTICATED: the clients would take a 401 for an expired session and sign the user out.
      throw rpcError(status.INVALID_ARGUMENT, 'auth.wrong_password');
    }
    await this.replacePassword(user, newPassword);
    return this.issueTokens(user);
  }

  /** Whoever knew the old password loses their sessions too. */
  private async replacePassword(user: User, newPassword: string): Promise<void> {
    await this.userService.setPassword(user, newPassword);
    await this.refreshTokenRepository.update({ userId: user.id, revoked: false }, { revoked: true });
  }

  private async issueTokens(user: User): Promise<Session> {
    const payload = { sub: user.id, username: user.username, role: user.role };
    const accessToken = this.jwtService.sign(payload);

    const refreshTokenValue = randomBytes(40).toString('hex');
    const expiresInDays = Number(this.configService.get<string>('JWT_REFRESH_EXPIRES_DAYS', '7'));
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    await this.refreshTokenRepository.save(
      this.refreshTokenRepository.create({
        userId: user.id,
        tokenHash: hashToken(refreshTokenValue),
        expiresAt,
      }),
    );

    return {
      accessToken,
      refreshToken: refreshTokenValue,
      user: toAccount(user),
    };
  }
}

function resetInvalid() {
  return rpcError(status.INVALID_ARGUMENT, 'auth.reset_invalid');
}
