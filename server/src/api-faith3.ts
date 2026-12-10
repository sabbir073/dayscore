import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { DATE_RE, L, Uid, toDate, dstr } from './common';
import { Db } from './db';
import { Feature } from './features';
import { P2 } from './p2';

/**
 * Faith completions (Phase 3 M35): the Hajj and Umrah guide (rites as steps with counters, duas and verses by reference,
 * checklist, optional group mode with a circle) and a private qada prayer tracker with gentle words only.
 */
export const QADA_PRAYERS = ['FAJR', 'DHUHR', 'ASR', 'MAGHRIB', 'ISHA', 'WITR'] as const;
const PRAYER_NAME: Record<string, L> = {
  FAJR: { en: 'Fajr', bn: 'ফজর' }, DHUHR: { en: 'Dhuhr', bn: 'যোহর' }, ASR: { en: 'Asr', bn: 'আসর' }, MAGHRIB: { en: 'Maghrib', bn: 'মাগরিব' }, ISHA: { en: 'Isha', bn: 'এশা' }, WITR: { en: 'Witr', bn: 'বিতর' },
};
const bd = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);

/** Pure: today's gentle suggestion from what is left and the per-day pace the person chose. */
export function qadaSuggestion(rows: { prayer: string; owed: number; made: number; perDay: number }[], doneToday: Record<string, number>): L | null {
  const open = rows.filter((r) => r.owed - r.made > 0 && (doneToday[r.prayer] ?? 0) < r.perDay);
  if (!open.length) return rows.some((r) => r.owed - r.made > 0) ? { en: 'Today\'s make-up is done. May Allah accept it.', bn: 'আজকের কাজা হয়ে গেছে। আল্লাহ কবুল করুন।' } : null;
  const parts = open.slice(0, 3).map((r) => ({ n: r.perDay - (doneToday[r.prayer] ?? 0), p: PRAYER_NAME[r.prayer] }));
  return {
    en: `If you can today: ${parts.map((x) => `${x.n} ${x.p.en}`).join(', ')}, next to the prayer of the time.`,
    bn: `আজ পারলে: ${parts.map((x) => `${x.p.bn} ${bd(x.n)}টি`).join(', ')}, ওয়াক্তের নামাজের পাশে।`,
  };
}

@Controller('hajj-umrah')
export class PilgrimageController {
  constructor(private db: Db, private p2: P2) {}

  private async trip(uid: string, id: string) {
    const t = await this.db.pilgrimageTrip.findFirst({ where: { id, userId: uid } });
    if (!t) throw new NotFoundException('Not found');
    return t;
  }

  @Feature('faith.hajjUmrah') @Get() async guide(@Uid() uid: string, @Query('kind') kind?: string) {
    const k = kind === 'HAJJ' ? 'HAJJ' : 'UMRAH';
    const rites = await this.db.pilgrimageRite.findMany({ where: { kind: k, status: { not: 'DRAFT' } }, orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] });
    const duaIds = [...new Set(rites.flatMap((r) => r.duaIds))];
    const ayahIds = [...new Set(rites.flatMap((r) => r.ayahs))];
    const [duas, ayahs, cfg, trip] = await Promise.all([
      this.db.dua.findMany({ where: { id: { in: duaIds } } }),
      this.db.quranAyah.findMany({ where: { id: { in: ayahIds } }, select: { id: true, surah: true, ayah: true, arabic: true, bn: true, en: true } }),
      this.db.appConfig.findUnique({ where: { key: 'faith.pilgrimage' } }),
      this.db.pilgrimageTrip.findFirst({ where: { userId: uid, kind: k }, orderBy: { createdAt: 'desc' } }),
    ]);
    const c = (cfg?.value ?? {}) as { checklist?: unknown[]; sources?: string };
    const circle = trip?.circleId ? await this.db.circle.findUnique({ where: { id: trip.circleId }, select: { id: true, name: true } }) : null;
    return {
      kind: k,
      reviewed: rites.length > 0 && rites.every((r) => r.status === 'PUBLISHED') && duas.every((d) => d.status === 'PUBLISHED'),
      rites: rites.map((r) => ({ ...r, duas: r.duaIds.map((id) => duas.find((d) => d.id === id)).filter(Boolean), verses: r.ayahs.map((id) => ayahs.find((a) => a.id === id)).filter(Boolean) })),
      checklist: c.checklist ?? [], sources: c.sources ?? '',
      trip: trip ? { ...trip, startDate: trip.startDate ? dstr(trip.startDate) : null, circle } : null,
      circles: (await this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, include: { circle: { select: { id: true, name: true, emoji: true } } } })).map((m) => m.circle),
    };
  }

  @Feature('faith.hajjUmrah') @Post('trip') async start(@Uid() uid: string, @Body() b: { kind: string; startDate?: string; circleId?: string | null }) {
    const kind = b?.kind === 'HAJJ' ? 'HAJJ' : 'UMRAH';
    if (b.circleId && !(await this.db.circleMember.findFirst({ where: { circleId: b.circleId, userId: uid, status: 'ACTIVE' } }))) throw new NotFoundException('Circle not found');
    const data = { startDate: b.startDate && DATE_RE.test(b.startDate) ? toDate(b.startDate) : null, circleId: b.circleId ?? null };
    const cur = await this.db.pilgrimageTrip.findFirst({ where: { userId: uid, kind } });
    return cur ? this.db.pilgrimageTrip.update({ where: { id: cur.id }, data }) : this.db.pilgrimageTrip.create({ data: { userId: uid, kind, ...data } });
  }

  /** Mark a rite done (or not). In group mode the circle sees a short "done" line, nothing else. */
  @Feature('faith.hajjUmrah') @Post('trip/:id/rite/:rite') async rite(@Uid() uid: string, @Param('id') id: string, @Param('rite') rite: string, @Body() b: { done: boolean }) {
    const t = await this.trip(uid, id);
    const r = await this.db.pilgrimageRite.findUnique({ where: { id: rite } });
    if (!r || r.kind !== t.kind) throw new NotFoundException('Rite not found');
    const done = b?.done !== false;
    const set = new Set(t.done);
    const was = set.has(rite);
    if (done) set.add(rite); else set.delete(rite);
    const out = await this.db.pilgrimageTrip.update({ where: { id }, data: { done: [...set] } });
    if (done && !was && t.circleId && (await this.db.circleMember.findFirst({ where: { circleId: t.circleId, userId: uid, status: 'ACTIVE' } }))) {
      const title = r.title as L;
      await this.db.circleMessage.create({ data: { circleId: t.circleId, userId: uid, kind: 'RITE', refId: rite, body: `${title.bn} ✓` } });
    }
    return out;
  }

  /** Counter for rounds (tawaf, sa'i, pebbles); saved so a dropped phone does not lose count. */
  @Feature('faith.hajjUmrah') @Post('trip/:id/count/:rite') async count(@Uid() uid: string, @Param('id') id: string, @Param('rite') rite: string, @Body() b: { count: number }) {
    const t = await this.trip(uid, id);
    const n = Math.max(0, Math.min(100, Math.round(Number(b?.count) || 0)));
    return this.db.pilgrimageTrip.update({ where: { id }, data: { counts: { ...((t.counts as Record<string, number>) ?? {}), [rite]: n } } });
  }

  @Feature('faith.hajjUmrah') @Post('trip/:id/check/:item') async check(@Uid() uid: string, @Param('id') id: string, @Param('item') item: string) {
    const t = await this.trip(uid, id);
    const s = new Set(t.checklist);
    if (s.has(item)) s.delete(item); else s.add(item.slice(0, 40));
    return this.db.pilgrimageTrip.update({ where: { id }, data: { checklist: [...s] } });
  }

  @Feature('faith.hajjUmrah') @Delete('trip/:id') async end(@Uid() uid: string, @Param('id') id: string) {
    await this.trip(uid, id);
    await this.db.pilgrimageTrip.delete({ where: { id } });
    return { ok: true };
  }
}

@Controller('qada')
export class QadaController {
  constructor(private db: Db, private p2: P2) {}

  @Feature('faith.qadaPrayer') @Get() async get(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const [rows, logs] = await Promise.all([
      this.db.qadaPrayer.findMany({ where: { userId: uid } }),
      this.db.qadaLog.findMany({ where: { userId: uid, date: toDate(today) } }),
    ]);
    const doneToday: Record<string, number> = {};
    for (const g of logs) doneToday[g.prayer] = (doneToday[g.prayer] ?? 0) + g.count;
    const list = QADA_PRAYERS.map((p) => {
      const r = rows.find((x) => x.prayer === p);
      return { prayer: p, name: PRAYER_NAME[p], owed: r?.owed ?? 0, made: r?.made ?? 0, left: Math.max(0, (r?.owed ?? 0) - (r?.made ?? 0)), perDay: r?.perDay ?? 1, today: doneToday[p] ?? 0 };
    });
    const total = list.reduce((s, x) => s + x.owed, 0), made = list.reduce((s, x) => s + x.made, 0);
    return { prayers: list, total, made, left: Math.max(0, total - made), suggestion: qadaSuggestion(list, doneToday), today };
  }

  /** Set (or correct) how many of a prayer are owed, and the daily pace. Editable any time. */
  @Feature('faith.qadaPrayer') @Put() async set(@Uid() uid: string, @Body() b: { prayer: string; owed?: number; made?: number; perDay?: number }) {
    if (!QADA_PRAYERS.includes(b?.prayer as any)) throw new BadRequestException('Pick a prayer');
    const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    const data: Record<string, number> = {};
    if (b.owed !== undefined) data.owed = n(b.owed, 100_000);
    if (b.made !== undefined) data.made = n(b.made, 100_000);
    if (b.perDay !== undefined) data.perDay = Math.max(1, n(b.perDay, 20));
    await this.db.qadaPrayer.upsert({ where: { userId_prayer: { userId: uid, prayer: b.prayer } }, create: { userId: uid, prayer: b.prayer, ...data }, update: data });
    return this.get(uid);
  }

  @Feature('faith.qadaPrayer') @Post('made') async made(@Uid() uid: string, @Body() b: { prayer: string; count?: number; undo?: boolean }) {
    if (!QADA_PRAYERS.includes(b?.prayer as any)) throw new BadRequestException('Pick a prayer');
    const r = await this.db.qadaPrayer.findUnique({ where: { userId_prayer: { userId: uid, prayer: b.prayer } } });
    if (!r) throw new BadRequestException('Set how many first');
    const today = await this.p2.today(uid);
    const k = Math.max(1, Math.min(20, Math.round(Number(b.count ?? 1))));
    if (b.undo) {
      const last = await this.db.qadaLog.findFirst({ where: { userId: uid, prayer: b.prayer, date: toDate(today) }, orderBy: { createdAt: 'desc' } });
      if (!last) return this.get(uid);
      await this.db.qadaLog.delete({ where: { id: last.id } });
      await this.db.qadaPrayer.update({ where: { id: r.id }, data: { made: Math.max(0, r.made - last.count) } });
      return this.get(uid);
    }
    const add = Math.min(k, Math.max(0, r.owed - r.made));
    if (!add) return this.get(uid);
    await this.db.qadaLog.create({ data: { userId: uid, prayer: b.prayer, date: toDate(today), count: add } });
    await this.db.qadaPrayer.update({ where: { id: r.id }, data: { made: r.made + add, lastAt: new Date() } });
    return this.get(uid);
  }
}
