import { Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';

/** Admin-only saga/stock diagnostics, forwarded to Java. */
@Roles(Role.ADMIN)
@Controller('admin/saga')
export class AdminSagaController {
  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  // Declared before :orderNumber so "stock" is never read as an order number.
  @Get('stock/:ticketItemId')
  getStock(@Param('ticketItemId', ParseIntPipe) ticketItemId: number) {
    return this.javaOrderClient.adminGetStock(ticketItemId);
  }

  @Get(':orderNumber')
  getSaga(@Param('orderNumber') orderNumber: string) {
    return this.javaOrderClient.adminGetSaga(orderNumber);
  }

  @Post('partitions/ensure')
  ensurePartitions() {
    return this.javaOrderClient.adminEnsurePartitions();
  }
}
