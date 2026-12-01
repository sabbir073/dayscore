import { Controller, Get } from '@nestjs/common';
import { Public } from './common';
import { Db } from './db';

@Controller()
export class HealthController {
  constructor(private db: Db) {}
  @Public() @Get('health') async health() {
    await this.db.$queryRaw`SELECT 1`;
    return { ok: true, service: 'dayscore-api', time: new Date().toISOString() };
  }
}
