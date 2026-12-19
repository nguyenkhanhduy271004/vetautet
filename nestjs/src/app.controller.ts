import { Controller, Get, UseGuards } from '@nestjs/common';
import { AppService } from './app.service.js';
import { MyLoggerDev } from './logger/my.logger.dev.js';

@Controller()
export class AppController {
  private logger = new MyLoggerDev();
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    this.logger.log('getHello');
    this.logger.error('getHello');
    this.logger.warn('getHello');
    this.logger.debug('getHello');
    this.logger.verbose('getHello');
    this.logger.fatal('getHello');
    return this.appService.getHello();
  }

}
