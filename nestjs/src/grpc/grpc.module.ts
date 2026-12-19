import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule } from '@nestjs/microservices';
import { UserModule } from '../user/user.module.js';
import { AuthUserGrpcController } from './auth-user-grpc.controller.js';
import { JAVA_ORDER_PACKAGE, javaOrderClientOptions } from './grpc-client.providers.js';
import { JavaOrderClientService } from './java-order-client.service.js';

@Module({
  imports: [
    UserModule,
    ClientsModule.registerAsync([
      {
        name: JAVA_ORDER_PACKAGE,
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (configService: ConfigService) =>
          javaOrderClientOptions(configService.get<string>('JAVA_GRPC_URL', 'localhost:6565')),
      },
    ]),
  ],
  controllers: [AuthUserGrpcController],
  providers: [JavaOrderClientService],
  exports: [JavaOrderClientService],
})
export class GrpcModule {}
