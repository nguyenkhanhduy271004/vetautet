import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { MailSenderService } from '../customer-email/mail-sender.service.js';
import { passwordResetEmail } from '../customer-email/customer-email.template.js';
import { AuthClientService } from '../grpc/auth-client.service.js';
import { PaymentLinksService } from '../order/payment-links.service.js';

@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    private readonly auth: AuthClientService,
    private readonly mail: MailSenderService,
    private readonly links: PaymentLinksService,
  ) {}

  /** The caller learns nothing about the account: same answer, without waiting for the mail server. */
  async sendResetLink(username: string): Promise<void> {
    if (!this.mail.enabled) throw new ServiceUnavailableException('auth.reset_unavailable');
    const ticket = await this.auth.requestPasswordReset(username.trim());
    if (!ticket.token) return;
    const mail = passwordResetEmail(ticket.username, this.links.resetPasswordUrl(ticket.token), ticket.validMinutes);
    this.mail
      .send(ticket.email, mail)
      .catch((err: Error) => this.logger.error(`Password reset email not sent: ${err.message}`));
  }
}
