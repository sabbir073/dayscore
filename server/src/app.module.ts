import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin';
import { CoreController } from './api-core';
import { LifeController } from './api-life';
import { MoneyController } from './api-money';
import { AuthController, AuthService } from './auth';
import { AuthGuard } from './common';
import { DayService } from './days';
import { Db } from './db';
import { HealthController } from './health';
import { ResourceController } from './resources';

@Module({
  imports: [
    JwtModule.register({ secret: process.env.JWT_SECRET ?? randomBytes(32).toString('hex'), signOptions: { expiresIn: '15m' } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 240 }]),
  ],
  controllers: [HealthController, AuthController, CoreController, LifeController, MoneyController, ResourceController, AdminController],
  providers: [Db, AuthService, DayService, { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
