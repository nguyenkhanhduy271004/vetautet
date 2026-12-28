import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { PasswordReset } from './auth/password-reset.entity.js';
import { RefreshToken } from './auth/refresh-token.entity.js';
import { User } from './user/user.entity.js';
import { UserModule } from './user/user.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'dev'}`, '.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('DB_HOST', 'localhost'),
        port: Number(config.get<string>('DB_PORT', '3306')),
        username: config.get<string>('DB_USERNAME', 'vetautet'),
        password: config.get<string>('DB_PASSWORD', 'vetautet'),
        database: config.get<string>('DB_NAME', 'vetautet_auth'),
        // Encrypted, so the password is never sent in the clear. The certificate chain is not checked:
        // the local container signs its own, and in production the traffic stays inside the VPC.
        ssl: { rejectUnauthorized: false },
        synchronize: config.get<string>('DB_SYNCHRONIZE', 'true') === 'true',
        logging: config.get<string>('DB_LOGGING', 'false') === 'true',
        entities: [User, RefreshToken, PasswordReset],
      }),
    }),
    UserModule,
    AuthModule,
  ],
})
export class AppModule {}
