import { Injectable, NotFoundException } from '@nestjs/common';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { AuthClientService } from '../grpc/auth-client.service.js';
import type { AdminOrdersQueryDto, AdminOverviewQueryDto } from './dto/admin-report-query.dto.js';

/** Back-office reads: figures come from Java, account names from auth-service. */
@Injectable()
export class AdminReportService {
  constructor(
    private readonly javaOrderClient: JavaOrderClientService,
    private readonly users: AuthClientService,
  ) {}

  overview(query: AdminOverviewQueryDto) {
    return this.javaOrderClient.adminGetOverview(query.from, query.to);
  }

  async listOrders(query: AdminOrdersQueryDto) {
    const keyword = query.q?.trim() ?? '';
    // Java knows buyers by id only, so a username is resolved here before searching.
    const buyerId = keyword ? await this.users.findUserId(keyword) : null;
    const page = await this.javaOrderClient.adminListOrders({
      from: query.from ?? '',
      to: query.to ?? '',
      status: query.status ?? '',
      needsAttention: query.attention ?? false,
      keyword,
      userId: buyerId ?? 0,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });
    const names = await this.users.findUsernames(page.orders.map((order) => order.userId));
    return {
      ...page,
      orders: page.orders.map((order) => ({ ...order, username: names.get(order.userId) ?? '' })),
    };
  }

  async getOrder(orderNumber: string) {
    const [order, saga] = await Promise.all([
      this.javaOrderClient.getOrder(orderNumber),
      this.javaOrderClient.adminGetSaga(orderNumber),
    ]);
    if (!order.orderNumber) {
      throw new NotFoundException('grpc.not_found');
    }
    const names = await this.users.findUsernames([order.userId]);
    return { ...order, username: names.get(order.userId) ?? '', saga: saga.found ? saga : null };
  }
}
