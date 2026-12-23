import { Controller, Get, Param, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { AdminReportService } from './admin-report.service.js';
import { AdminOrdersQueryDto, AdminOverviewQueryDto } from './dto/admin-report-query.dto.js';

/** Dashboard figures and the order desk (ADMIN only). */
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminReportController {
  constructor(private readonly reports: AdminReportService) {}

  @Get('overview')
  overview(@Query() query: AdminOverviewQueryDto) {
    return this.reports.overview(query);
  }

  @Get('orders')
  listOrders(@Query() query: AdminOrdersQueryDto) {
    return this.reports.listOrders(query);
  }

  @Get('orders/:orderNumber')
  getOrder(@Param('orderNumber') orderNumber: string) {
    return this.reports.getOrder(orderNumber);
  }
}
