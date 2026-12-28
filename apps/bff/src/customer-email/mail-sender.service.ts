import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface Mail {
  subject: string;
  html: string;
  text: string;
  /** PNGs the HTML shows as cid:<cid>. Gmail drops data: URLs, so they travel as attachments. */
  images: Array<{ cid: string; filename: string; content: Buffer }>;
}

/** Sends over any SMTP server (SES, Gmail, or Mailpit locally). Without SMTP_HOST and MAIL_FROM it is off. */
@Injectable()
export class MailSenderService implements OnModuleDestroy {
  private readonly logger = new Logger(MailSenderService.name);
  private readonly transport: Transporter | null = null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST', '');
    this.from = config.get<string>('MAIL_FROM', '');
    if (!host || !this.from) {
      this.logger.warn('SMTP_HOST or MAIL_FROM is not set: customers get no email');
      return;
    }
    const port = Number(config.get<string>('SMTP_PORT') || 587);
    const user = config.get<string>('SMTP_USER', '');
    this.transport = createTransport({
      host,
      port,
      secure: port === 465,
      // A password must never leave unencrypted; a local mail catcher has neither password nor TLS.
      requireTLS: user !== '',
      auth: user ? { user, pass: config.get<string>('SMTP_PASSWORD', '') } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  get enabled(): boolean {
    return this.transport !== null;
  }

  async send(to: string, mail: Mail): Promise<void> {
    if (!this.transport) throw new Error('Email is not configured');
    await this.transport.sendMail({
      from: this.from,
      to: { name: '', address: to },
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.images.map((image) => ({ ...image, contentType: 'image/png', contentDisposition: 'inline' as const })),
    });
  }

  onModuleDestroy() {
    this.transport?.close();
  }
}
