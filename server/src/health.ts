import { FeatureExempt } from './features';
import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Public } from './common';
import { Db } from './db';

const MEDIA_DIR = process.env.MEDIA_DIR ?? join(process.cwd(), 'media');
const TYPES: Record<string, string> = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' };

@FeatureExempt('admin or system')
@Controller()
export class HealthController {
  constructor(private db: Db) {}

  @Public() @Get() root() {
    return { service: 'dayscore-api', ok: true, message: 'DayScore API is running. This address is used by the DayScore app.', health: '/v1/health' };
  }

  @Public() @Get('health') async health() {
    await this.db.$queryRaw`SELECT 1`;
    return { ok: true, service: 'dayscore-api', time: new Date().toISOString() };
  }

  /** Photos and illustrations for the app, by key (for example `mosque` or `art-walk`). Kept out of the app to keep it small. */
  @Public() @Get('media/:key') media(@Param('key') key: string, @Res() res: Response) {
    const name = key.replace(/\.[a-z]+$/, '');
    if (!/^[a-z0-9-]{1,40}$/.test(name)) throw new NotFoundException('No such picture');
    for (const ext of Object.keys(TYPES)) {
      const file = join(MEDIA_DIR, `${name}.${ext}`);
      if (existsSync(file)) {
        res.setHeader('Content-Type', TYPES[ext]);
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.sendFile(file);
        return;
      }
    }
    throw new NotFoundException('No such picture');
  }
}
