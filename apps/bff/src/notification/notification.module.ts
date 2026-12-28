import { Module } from '@nestjs/common';
import { CustomerEmailRepository } from '../customer-email/customer-email.repository.js';
import { CustomerEmailWorker } from '../customer-email/customer-email.worker.js';
import { MailModule } from '../customer-email/mail.module.js';
import { GrpcModule } from '../grpc/grpc.module.js';
import { OrderModule } from '../order/order.module.js';
import { TicketModule } from '../ticket/ticket.module.js';
import { NotificationLocalizer } from './notification.localizer.js';
import { NotificationListenerService } from './notification-listener.service.js';
import { NotificationQueueService } from './notification-queue.service.js';
import { NotificationController } from './notification.controller.js';
import { NotificationRepository } from './notification.repository.js';
import { NotificationService } from './notification.service.js';
import { OrderEventWorker } from './order-event.worker.js';
import { OrderEventsConsumer } from './order-events.consumer.js';
import { pgPoolProvider } from './pg-pool.provider.js';

@Module({
  imports: [GrpcModule, OrderModule, TicketModule, MailModule],
  controllers: [NotificationController],
  providers: [
    pgPoolProvider,
    NotificationRepository,
    NotificationQueueService,
    NotificationListenerService,
    OrderEventWorker,
    OrderEventsConsumer,
    NotificationLocalizer,
    NotificationService,
    CustomerEmailRepository,
    CustomerEmailWorker,
  ],
  exports: [pgPoolProvider],
})
export class NotificationModule {}
