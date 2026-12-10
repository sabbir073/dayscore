import { FeatureExempt } from './features';
import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ADMIN_ROLES, AuthUser, Me, Roles } from './common';
import { Db } from './db';

/** Content that must be checked by a qualified person before people see it as reviewed. */
const QUEUES: Record<string, { model: string; id: string; role: string; title: string }> = {
  conditions: { model: 'conditionRule', id: 'id', role: 'REVIEWER_MEDICAL', title: 'title' },
  foods: { model: 'foodItem', id: 'id', role: 'REVIEWER_MEDICAL', title: 'name' },
  activities: { model: 'activityItem', id: 'slug', role: 'REVIEWER_MEDICAL', title: 'name' },
  prayers: { model: 'activityItem', id: 'slug', role: 'REVIEWER_FAITH', title: 'name' },
  duas: { model: 'dua', id: 'id', role: 'REVIEWER_FAITH', title: 'title' },
  articles: { model: 'selfCareArticle', id: 'id', role: 'REVIEWER_MEDICAL', title: 'title' },
  'cycle-rules': { model: 'cycleRule', id: 'id', role: 'REVIEWER_MEDICAL', title: 'action' },
  vaccines: { model: 'vaccineScheduleItem', id: 'id', role: 'REVIEWER_MEDICAL', title: 'name' },
  'milestone-items': { model: 'milestoneItem', id: 'id', role: 'REVIEWER_MEDICAL', title: 'text' },
  'growth-rules': { model: 'growthAlertRule', id: 'id', role: 'REVIEWER_MEDICAL', title: 'message' },
  pilgrimage: { model: 'pilgrimageRite', id: 'id', role: 'REVIEWER_FAITH', title: 'title' },
  hadith: { model: 'hadith', id: 'id', role: 'REVIEWER_FAITH', title: 'text' },
  'islamic-articles': { model: 'selfCareArticle', id: 'id', role: 'REVIEWER_FAITH', title: 'title' },
};

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES, 'REVIEWER_MEDICAL', 'REVIEWER_FAITH')
@Controller('admin/review')
export class ReviewController {
  constructor(private db: Db) {}

  @Get() async queue(@Me() me: AuthUser) {
    const out: Record<string, unknown[]> = {};
    for (const [name, q] of Object.entries(QUEUES)) {
      if (!ADMIN_ROLES.includes(me.role) && me.role !== q.role) continue;
      const where: any = name === 'hadith' ? { status: { not: 'PUBLISHED' } } : name === 'islamic-articles' ? { area: 'ISLAM', reviewedById: null } : name === 'articles' ? { area: { not: 'ISLAM' }, reviewedById: null } : name === 'prayers' ? { kind: 'PRAYER', reviewedAt: null } : name === 'activities' ? { kind: { not: 'PRAYER' }, reviewedById: null } : ['conditions', 'cycle-rules', 'vaccines', 'milestone-items', 'growth-rules', 'pilgrimage'].includes(name) ? { status: { not: 'PUBLISHED' } } : { reviewedById: null };
      out[name] = await (this.db as any)[q.model].findMany({ where, take: 200 });
    }
    return out;
  }

  /** Marks an item reviewed (and published) with who did it and when. */
  @Post(':queue/:id/approve') async approve(@Me() me: AuthUser, @Param('queue') queue: string, @Param('id') id: string, @Body() b: { note?: string } = {}) {
    const q = QUEUES[queue];
    if (!q) throw new NotFoundException('Unknown queue');
    if (!ADMIN_ROLES.includes(me.role) && me.role !== q.role) throw new ForbiddenException('Not your queue');
    const m = (this.db as any)[q.model];
    const before = await m.findUnique({ where: { [q.id]: id } });
    if (!before) throw new NotFoundException('Not found');
    const data: any = queue === 'hadith' ? { status: 'PUBLISHED', reviewedBy: me.id } : { status: 'PUBLISHED', reviewedById: me.id };
    if ('reviewedAt' in before) data.reviewedAt = new Date();
    const row = await m.update({ where: { [q.id]: id }, data });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'review', entity: queue, entityId: id, before, after: { ...row, note: b.note ?? '' } } });
    return row;
  }
}
