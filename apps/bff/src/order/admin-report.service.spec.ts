import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdminReportService } from './admin-report.service.js';

function makeService(buyerId: number | null = null, order: Record<string, unknown> = {}) {
  const client = {
    adminListOrders: vi.fn().mockResolvedValue({ orders: [{ orderNumber: 'ORD1', userId: 7 }], total: 1, page: 1, limit: 20 }),
    getOrder: vi.fn().mockResolvedValue(order),
    adminGetSaga: vi.fn().mockResolvedValue({ found: false }),
  };
  const users = {
    findUserId: vi.fn().mockResolvedValue(buyerId),
    findUsernames: vi.fn().mockResolvedValue(new Map([[7, 'alice']])),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { service: new AdminReportService(client as any, users as any), client, users };
}

describe('AdminReportService', () => {
  it('searches by the id of the buyer whose username was typed, and names each buyer', async () => {
    const { service, client } = makeService(7);
    const page = await service.listOrders({ q: ' alice ' });
    expect(client.adminListOrders).toHaveBeenCalledWith(expect.objectContaining({ keyword: 'alice', userId: 7 }));
    expect(page.orders[0].username).toBe('alice');
  });

  it('does not look up a user when nothing was typed', async () => {
    const { service, client, users } = makeService();
    await service.listOrders({ attention: true });
    expect(users.findUserId).not.toHaveBeenCalled();
    expect(client.adminListOrders).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: '', userId: 0, needsAttention: true, page: 1 }),
    );
  });

  it('answers 404 for an unknown order and null for an order without a saga', async () => {
    await expect(makeService().service.getOrder('nope')).rejects.toBeInstanceOf(NotFoundException);
    const { service } = makeService(null, { orderNumber: 'ORD1', userId: 7 });
    await expect(service.getOrder('ORD1')).resolves.toMatchObject({ username: 'alice', saga: null });
  });
});
