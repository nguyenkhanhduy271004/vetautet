import { NestApplication, NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { join } from 'path';
import { createAppLogger } from './logger/app.logger.js';
import { NestWinstonLogger } from './logger/nest-winston.logger.js';
import { I18nExceptionFilter } from './i18n/i18n-exception.filter.js';
import { I18nService } from './i18n/i18n.service.js';
import { validationExceptionFactory } from './i18n/validation.js';

async function bootstrap() {
  const winstonLogger = createAppLogger(
    'bff',
    process.env.LOGSTASH_HOST ?? 'localhost',
    Number(process.env.LOGSTASH_PORT ?? 5044),
  );

  const app = await NestFactory.create<NestApplication>(AppModule, {
    instrument: ObserveInstrument,
    logger: new NestWinstonLogger(winstonLogger),
  });

  const configService = app.get(ConfigService);

  // Behind Caddy: take the client's IP from X-Forwarded-For, but only when a private address (the proxy) sent it.
  app.getHttpAdapter().getInstance().set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, exceptionFactory: validationExceptionFactory }),
  );
  // Translates every error into the caller's language.
  app.useGlobalFilters(new I18nExceptionFilter(app.get(I18nService)));
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
    // User content: never let the browser sniff an image into HTML/script.
    setHeaders: (res: Response) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  });
  app.useStaticAssets(join(process.cwd(), 'html'), {
    prefix: '/demo/',
  });

  await app.listen(configService.get<string>('PORT', '3000'));
}
await bootstrap();
