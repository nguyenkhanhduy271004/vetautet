import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { GrpcModule } from '../grpc/grpc.module.js';
import { AuthController } from './auth.controller.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [GrpcModule, PassportModule],
  controllers: [AuthController],
  providers: [JwtStrategy],
})
export class AuthModule {}
