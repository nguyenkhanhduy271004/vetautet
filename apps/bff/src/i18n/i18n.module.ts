import { Global, Module } from '@nestjs/common';
import { I18nController } from './i18n.controller.js';
import { i18nPgPoolProvider, I18nRepository } from './i18n.repository.js';
import { I18nService } from './i18n.service.js';

@Global()
@Module({
  controllers: [I18nController],
  providers: [i18nPgPoolProvider, I18nRepository, I18nService],
  exports: [I18nService],
})
export class I18nModule {}
