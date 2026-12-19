import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { Lang } from './lang.decorator.js';
import type { Locale } from './i18n.constants.js';
import { I18nService } from './i18n.service.js';
import { V } from './validation.js';

class UpdateMessageDto {
  @IsOptional()
  @IsString(V)
  vi?: string;

  @IsOptional()
  @IsString(V)
  en?: string;
}

@Controller()
export class I18nController {
  constructor(private readonly i18n: I18nService) {}

  /** Which language the server resolved for this request (handy for debugging headers). */
  @Public()
  @Get('i18n/locale')
  locale(@Lang() locale: Locale) {
    return { locale };
  }

  @Roles(Role.ADMIN)
  @Get('admin/i18n/messages')
  async list(@Query('q') q?: string) {
    return { items: await this.i18n.list(q?.trim() || undefined) };
  }

  @Roles(Role.ADMIN)
  @Put('admin/i18n/messages/:key')
  update(@Param('key') key: string, @Body() dto: UpdateMessageDto) {
    return this.i18n.upsert(key, { vi: dto.vi, en: dto.en });
  }

  @Roles(Role.ADMIN)
  @Post('admin/i18n/reload')
  async reload() {
    return { count: await this.i18n.reload() };
  }
}
