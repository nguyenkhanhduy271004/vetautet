import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { TicketModule } from '../ticket/ticket.module.js';
import { AdminPromotionController } from './admin-promotion.controller.js';
import { AdminReportController } from './admin-report.controller.js';
import { AdminReportService } from './admin-report.service.js';
import { AdminSagaController } from './admin-saga.controller.js';
import { AdminTripController } from './admin-trip.controller.js';
import { CatalogController } from './catalog.controller.js';
import { HomeController } from './home.controller.js';
import { OrderController } from './order.controller.js';
import { OrderService } from './order.service.js';
import { PaymentCallbackController } from './payment-callback.controller.js';
import { PaymentLinksService } from './payment-links.service.js';

@Module({
  imports: [GrpcModule, TicketModule],
  controllers: [CatalogController, OrderController, AdminSagaController, AdminReportController, AdminPromotionController, AdminTripController, HomeController, PaymentCallbackController],
  providers: [OrderService, AdminReportService, PaymentLinksService],
  exports: [PaymentLinksService],
})
export class OrderModule {}
