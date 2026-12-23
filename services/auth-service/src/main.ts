import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppModule } from './app.module.js';
import { createAppLogger } from './logger/app.logger.js';
import { NestWinstonLogger } from './logger/nest-winston.logger.js';

const logger = createAppLogger('auth-service', process.env.LOGSTASH_HOST ?? 'localhost', Number(process.env.LOGSTASH_PORT ?? 5044));

// gRPC only: the browser and the app reach accounts through the BFF.
const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
  logger: new NestWinstonLogger(logger),
  transport: Transport.GRPC,
  options: {
    package: 'vetautet.auth',
    protoPath: join(dirname(fileURLToPath(import.meta.url)), 'grpc', 'proto', 'auth.proto'),
    url: `0.0.0.0:${process.env.GRPC_SERVER_PORT ?? '50051'}`,
    loader: { longs: Number, defaults: true },
  },
});
await app.listen();
