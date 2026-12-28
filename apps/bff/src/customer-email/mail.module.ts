import { Module } from '@nestjs/common';
import { MailSenderService } from './mail-sender.service.js';

@Module({ providers: [MailSenderService], exports: [MailSenderService] })
export class MailModule {}
