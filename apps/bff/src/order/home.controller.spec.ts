import { describe, expect, it, vi } from 'vitest';
import { HomeController } from './home.controller.js';

const stations = [{ id: 1, code: 'SGN', name: 'Sài Gòn', region: 'Nam' }];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const controller = (client: Record<string, unknown>) => new HomeController(client as any);

describe('HomeController', () => {
  it('returns stations and promotions together', async () => {
    const promotions = [{ id: 1 }];
    const home = controller({
      listStations: vi.fn().mockResolvedValue({ stations }),
      listPromotions: vi.fn().mockResolvedValue({ promotions }),
    });
    await expect(home.home()).resolves.toEqual({ stations, promotions });
  });

  it('still serves the stations when promotions fail, but not the other way round', async () => {
    const down = vi.fn().mockRejectedValue(new Error('down'));
    await expect(
      controller({ listStations: vi.fn().mockResolvedValue({ stations }), listPromotions: down }).home(),
    ).resolves.toEqual({ stations, promotions: [] });
    await expect(
      controller({ listStations: down, listPromotions: vi.fn().mockResolvedValue({ promotions: [] }) }).home(),
    ).rejects.toThrow('down');
  });
});
