import { NestApplication, NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AUTH_PROTO_PATH } from './grpc/proto-path.util.js';
import { createAppLogger } from './logger/app.logger.js';
import { NestWinstonLogger } from './logger/nest-winston.logger.js';

async function bootstrap() {
  const winstonLogger = createAppLogger(
    'nestjs',
    process.env.LOGSTASH_HOST ?? 'localhost',
    Number(process.env.LOGSTASH_PORT ?? 5044),
  );

  const app = await NestFactory.create<NestApplication>(AppModule, {
    instrument: ObserveInstrument,
    logger: new NestWinstonLogger(winstonLogger),
  });

  const configService = app.get(ConfigService);

  app.enableCors();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });
  app.useStaticAssets(join(process.cwd(), 'html'), {
    prefix: '/demo/',
  });

  // gRPC server: Java calls back into AuthUserService (see src/grpc).
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'vetautet.auth',
      protoPath: AUTH_PROTO_PATH,
      url: `0.0.0.0:${configService.get<string>('GRPC_SERVER_PORT', '50051')}`,
      loader: { longs: Number, defaults: true },
    },
  });

  await app.startAllMicroservices();
  await app.listen(configService.get<string>('PORT', '3000'));
}
await bootstrap();
