import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { GrpcModule } from '../grpc/grpc.module.js';
import { MailModule } from '../customer-email/mail.module.js';
import { OrderModule } from '../order/order.module.js';
import { AuthController } from './auth.controller.js';
import { PasswordService } from './password.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [GrpcModule, PassportModule, MailModule, OrderModule],
  controllers: [AuthController],
  providers: [JwtStrategy, PasswordService],
})
export class AuthModule {}
