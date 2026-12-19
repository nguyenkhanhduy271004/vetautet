import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
import { User } from '../user/entities/user.entity.js';
import { UserService } from '../user/user.service.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { RefreshToken } from './entities/refresh-token.entity.js';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user: { id: number; username: string; email: string | null | undefined; role: string };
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

  async register(dto: RegisterUserDto): Promise<TokenPair> {
    const user = await this.userService.create(dto);
    return this.issueTokens(user);
  }

  async login(dto: LoginUserDto): Promise<TokenPair> {
    const user = await this.userService.findByUsername(dto.username);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('auth.invalid_credentials');
    }
    const isPasswordValid = await this.userService.verifyPassword(user, dto.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('auth.invalid_credentials');
    }
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const tokenHash = hashToken(refreshToken);
    const stored = await this.refreshTokenRepository.findOne({ where: { tokenHash } });
    if (!stored || stored.revoked || stored.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('auth.refresh_invalid');
    }

    // Rotate on every use with a conditional UPDATE: of two concurrent refreshes with the same
    // token only one flips revoked 0 -> 1 (affected = 1); the other loses and gets a 401.
    const { affected } = await this.refreshTokenRepository.update({ id: stored.id, revoked: false }, { revoked: true });
    if (!affected) {
      throw new UnauthorizedException('auth.refresh_invalid');
    }

    const user = await this.userService.findById(stored.userId);
    if (!user.isActive) {
      throw new UnauthorizedException('auth.user_inactive');
    }

    return this.issueTokens(user);
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = hashToken(refreshToken);
    await this.refreshTokenRepository.update({ tokenHash }, { revoked: true });
  }

  private async issueTokens(user: User): Promise<TokenPair> {
    const payload = { sub: user.id, username: user.username, role: user.role };
    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m') as JwtSignOptions['expiresIn'],
    });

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
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
    };
  }
}
