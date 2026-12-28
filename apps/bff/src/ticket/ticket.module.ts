import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { AdminTicketController } from './admin-ticket.controller.js';
import { TicketCodeService } from './ticket-code.service.js';

@Module({
  imports: [GrpcModule],
  controllers: [AdminTicketController],
  providers: [TicketCodeService],
  exports: [TicketCodeService],
})
export class TicketModule {}
