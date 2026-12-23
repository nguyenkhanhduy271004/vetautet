import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientsModule } from '@nestjs/microservices';
import { AuthClientService } from './auth-client.service.js';
import { AUTH_PACKAGE, authClientOptions, JAVA_ORDER_PACKAGE, javaOrderClientOptions } from './grpc-client.providers.js';
import { JavaOrderClientService } from './java-order-client.service.js';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: JAVA_ORDER_PACKAGE,
        inject: [ConfigService],
        useFactory: (config: ConfigService) =>
          javaOrderClientOptions(config.get<string>('JAVA_GRPC_URL', 'localhost:6565')),
      },
      {
        name: AUTH_PACKAGE,
        inject: [ConfigService],
        useFactory: (config: ConfigService) => authClientOptions(config.get<string>('AUTH_GRPC_URL', 'localhost:50051')),
      },
    ]),
  ],
  providers: [JavaOrderClientService, AuthClientService],
  exports: [JavaOrderClientService, AuthClientService],
})
export class GrpcModule {}
