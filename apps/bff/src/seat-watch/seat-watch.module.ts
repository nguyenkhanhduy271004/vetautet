import { Module } from '@nestjs/common';
import { MailModule } from '../customer-email/mail.module.js';
import { GrpcModule } from '../grpc/grpc.module.js';
import { NotificationModule } from '../notification/notification.module.js';
import { OrderModule } from '../order/order.module.js';
import { SeatWatchController } from './seat-watch.controller.js';
import { SeatWatchJob } from './seat-watch.job.js';
import { SeatWatchRepository } from './seat-watch.repository.js';
import { SeatWatchService } from './seat-watch.service.js';

@Module({
  imports: [GrpcModule, OrderModule, MailModule, NotificationModule],
  controllers: [SeatWatchController],
  providers: [SeatWatchRepository, SeatWatchService, SeatWatchJob],
})
export class SeatWatchModule {}
