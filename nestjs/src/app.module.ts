import { ClassSerializerInterceptor, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard.js';
import { RolesGuard } from './auth/guards/roles.guard.js';
import { RefreshToken } from './auth/entities/refresh-token.entity.js';
import { ChatModule } from './chat/chat.module.js';
import { LlmModule } from './llm/llm.module.js';
import { KnowledgeModule } from './knowledge/knowledge.module.js';
import { MyLoggerDev } from './logger/my.logger.dev.js';
import { NotificationModule } from './notification/notification.module.js';
import { OrderModule } from './order/order.module.js';
import { I18nModule } from './i18n/i18n.module.js';
import { I18nMessage } from './i18n/entities/i18n-message.entity.js';
import { User } from './user/entities/user.entity.js';
import { UserModule } from './user/user.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'dev'}`, '.env'],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        host: configService.get<string>('DB_HOST', 'localhost'),
        port: configService.get<number>('DB_PORT', 3306),
        username: configService.get<string>('DB_USERNAME', 'vetautet'),
        password: configService.get<string>('DB_PASSWORD', 'vetautet'),
        database: configService.get<string>('DB_NAME', 'vetautet_auth'),
        synchronize: configService.get<string>('DB_SYNCHRONIZE', 'true') === 'true',
        logging: configService.get<string>('DB_LOGGING', 'false') === 'true',
        entities: [User, RefreshToken, I18nMessage],
        migrations: [],
        subscribers: [],
      }),
    }),
    I18nModule,
    AuthModule,
    UserModule,
    OrderModule,
    NotificationModule,
    LlmModule,
    KnowledgeModule,
    ChatModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    MyLoggerDev,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Add any middleware configuration here if needed
  }
}
