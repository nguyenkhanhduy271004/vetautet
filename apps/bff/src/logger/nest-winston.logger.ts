import { LoggerService } from '@nestjs/common';
import { Logger } from 'winston';

export class NestWinstonLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, ...optionalParams: unknown[]) {
    this.logger.info(this.stringify(message), { context: optionalParams });
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    this.logger.error(this.stringify(message), { context: optionalParams });
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    this.logger.warn(this.stringify(message), { context: optionalParams });
  }

  debug(message: unknown, ...optionalParams: unknown[]) {
    this.logger.debug(this.stringify(message), { context: optionalParams });
  }

  verbose(message: unknown, ...optionalParams: unknown[]) {
    this.logger.verbose(this.stringify(message), { context: optionalParams });
  }

  private stringify(message: unknown): string {
    return typeof message === 'string' ? message : JSON.stringify(message);
  }
}
