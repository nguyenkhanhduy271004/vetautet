import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { I18nMessage } from './entities/i18n-message.entity.js';
import { I18nController } from './i18n.controller.js';
import { I18nService } from './i18n.service.js';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([I18nMessage])],
  controllers: [I18nController],
  providers: [I18nService],
  exports: [I18nService],
})
export class I18nModule {}
