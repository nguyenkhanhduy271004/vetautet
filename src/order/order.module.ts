import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { NotificationModule } from '../notification/notification.module.js';
import { AdminSagaController } from './admin-saga.controller.js';
import { CatalogController } from './catalog.controller.js';
import { OrderController } from './order.controller.js';
import { OrderService } from './order.service.js';

@Module({
  imports: [GrpcModule, NotificationModule],
  controllers: [CatalogController, OrderController, AdminSagaController],
  providers: [OrderService],
})
export class OrderModule {}
