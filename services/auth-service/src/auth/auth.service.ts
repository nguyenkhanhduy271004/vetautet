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
import { RefreshToken } from './refresh-token.entity.js';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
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
