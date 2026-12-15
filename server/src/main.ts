import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) throw new Error('JWT_SECRET is required in production');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('v1');
  // Quran imports (whole editions, word sets) arrive as one JSON body.
  app.useBodyParser('json', { limit: '30mb' });
  // Admin video uploads (Phase 3 M35) arrive as the raw file; ffmpeg compresses them on the server.
  app.useBodyParser('raw', { type: ['video/*'], limit: '80mb' });
  // Admin dish photos arrive the same way; the server shrinks them to a small WebP.
  app.useBodyParser('raw', { type: ['image/*'], limit: '12mb' });
  // The admin dashboard is a static site that starts itself with small inline scripts, so those are allowed.
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: { directives: { 'script-src': ["'self'", "'unsafe-inline'"], 'connect-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'] } },
  }));
  const adminDir = process.env.ADMIN_DIR ?? join(process.cwd(), 'admin');
  if (existsSync(adminDir)) app.useStaticAssets(adminDir, { prefix: '/admin', maxAge: '1h' });
  const origins = (process.env.CORS_ORIGINS ?? '*').split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors({ origin: origins.includes('*') ? '*' : origins });
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}
void bootstrap();
