import { describe, expect, it, vi } from 'vitest';
import { PasswordService } from './password.service.js';

function setup(token: string, enabled = true) {
  const auth = { requestPasswordReset: vi.fn(async () => ({ token, username: 'an', email: token && 'an@example.com', validMinutes: 30 })) };
  const mail = { enabled, send: vi.fn(async (_to: string, _mail: { text: string }) => undefined) };
  const links = { resetPasswordUrl: (t: string) => `https://web/reset-password#${t}` };
  return { service: new PasswordService(auth as never, mail as never, links as never), auth, mail };
}

describe('PasswordService', () => {
  it('mails the link to the account address', async () => {
    const { service, mail } = setup('tok');
    await service.sendResetLink(' an ');
    expect(mail.send.mock.calls[0][0]).toBe('an@example.com');
    expect(mail.send.mock.calls[0][1].text).toContain('https://web/reset-password#tok');
  });

  it('answers the same for an unknown account, and says so when mail is off', async () => {
    const unknown = setup('');
    await expect(unknown.service.sendResetLink('x')).resolves.toBeUndefined();
    expect(unknown.mail.send).not.toHaveBeenCalled();
    const off = setup('tok', false);
    await expect(off.service.sendResetLink('an')).rejects.toThrow('auth.reset_unavailable');
    expect(off.auth.requestPasswordReset).not.toHaveBeenCalled();
  });
});
