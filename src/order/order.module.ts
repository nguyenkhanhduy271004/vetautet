import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { OrderController } from './order.controller.js';

@Module({
  imports: [GrpcModule],
  controllers: [OrderController],
})
export class OrderModule {}
