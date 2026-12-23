import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { UserController } from './user.controller.js';

@Module({
  imports: [GrpcModule],
  controllers: [UserController],
})
export class UserModule {}
