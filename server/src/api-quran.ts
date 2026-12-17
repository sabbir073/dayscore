/**
 * Phase 3 M29 — Quran module run from admin (Part 3): reader, word by word, audio, tafsir notes, search, personal state,
 * reports, hifz with spaced Today tasks; admin imports, two-reviewer approvals, correction queue and a nightly checksum.
 * The app never generates or edits scripture: it serves imported, licensed sources and reviewer-approved edits only.
 */
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Query } from '@nestjs/common';
import { ADMIN_ROLES, AuthUser, Me, Roles, Uid, addDays, dstr, toDate } from './common';
import { Db } from './db';
import { DayService } from './days';
import { Feature, FeatureExempt, Features } from './features';
import { P2 } from './p2';
import { AyahRow, JUZ_AMMA_ORDER, checksum, hifzNext, parseJsonRows, parsePipe, plainArabic, verifyCounts } from './quran-data';

/** Imports are served once published; the seeded open-source imports are served while pending, with a note. */
const SERVED = ['PUBLISHED', 'PENDING', 'REVIEW'];
const APPROVERS = ['REVIEWER_FAITH', 'SUPER_ADMIN'];
const REPORT_KINDS = ['TYPO', 'MEANING', 'AUDIO', 'TRANSLATION', 'OTHER'];
type Approval = { id: string; role: string; at: string };

@Injectable()
export class Quran implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db, private features: Features) {}

  onModuleInit() {
    // Nightly integrity check (Part 3.3), checked hourly and run once a day after 02:00 server time.
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => { void this.nightly(); }, 3600_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async nightly() {
    const e = await this.db.quranEdition.findFirst({ where: { isDefault: true } });
    if (!e || new Date().getHours() < 2 || (e.lastCheckAt && Date.now() - e.lastCheckAt.getTime() < 20 * 3600_000)) return;
    await this.integrity('system');
  }

  /** Compare the served Arabic text with the locked edition checksum; on mismatch restore the last good text and go read-only. */
  async integrity(actorId: string) {
    const e = await this.db.quranEdition.findFirst({ where: { isDefault: true } });
    if (!e || !e.checksum) return { ok: true, skipped: true };
    const live = await this.db.quranAyah.findMany({ select: { surah: true, ayah: true, arabic: true } });
    const ok = checksum(live.map((r) => ({ surah: r.surah, ayah: r.ayah, text: r.arabic }))) === e.checksum;
    await this.db.quranEdition.update({ where: { id: e.id }, data: { lastCheckAt: new Date(), lastCheckOk: ok } });
    if (!ok) {
      const good = await this.db.quranEditionAyah.findMany({ where: { editionId: e.id } });
      if (checksum(good) === e.checksum) for (const g of good) await this.db.quranAyah.updateMany({ where: { surah: g.surah, ayah: g.ayah, NOT: { arabic: g.text } }, data: { arabic: g.text, plain: plainArabic(g.text) } });
      await this.db.featureFlag.updateMany({ where: { key: 'faith.quran.reader' }, data: { state: 'OFF', enabled: false, offBehavior: 'READ_ONLY', reason: 'Checksum mismatch: reader set to read-only on the last good text', updatedBy: 'system' } });
      await this.db.featureFlagAudit.create({ data: { key: 'faith.quran.reader', action: 'INTEGRITY', after: { state: 'OFF', offBehavior: 'READ_ONLY' }, reason: 'Nightly Quran checksum mismatch', actorId } });
      await this.db.auditLog.create({ data: { actorId, action: 'alert', entity: 'quran', entityId: e.id, after: { message: 'Quran text checksum mismatch. Restored the locked text; reader is read-only until an admin turns it back on.' } } });
      this.features.invalidate();
    }
    return { ok };
  }

  async defaults(language?: string) {
    const trs = await this.db.quranTranslation.findMany({ where: { enabled: true, status: { in: SERVED } }, orderBy: { sortOrder: 'asc' } });
    return { all: trs, byLang: (l: string) => trs.find((t) => t.language === l && t.isDefault) ?? trs.find((t) => t.language === l), language };
  }

  /** Ayahs with translations, words (when on) and tafsir flags, for a surah, juz or page. */
  async ayahs(uid: string, where: { surah?: number; juz?: number; page?: number }, q: { tr?: string; words?: string }) {
    const ayahs = await this.db.quranAyah.findMany({ where, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }] });
    if (!ayahs.length) throw new NotFoundException('Nothing here');
    const keys = ayahs.map((a) => ({ surah: a.surah, ayah: a.ayah }));
    const { all, byLang } = await this.defaults();
    const ids = q.tr ? q.tr.split(',').filter((id) => all.some((t) => t.id === id)) : [byLang('bn')?.id, byLang('en')?.id].filter(Boolean) as string[];
    const texts = ids.length ? await this.db.quranTranslationText.findMany({ where: { translationId: { in: ids }, OR: keys } }) : [];
    const tmap = new Map(texts.map((t) => [`${t.translationId}|${t.surah}:${t.ayah}`, t.text]));
    const wbwOn = q.words === '1' && (await this.features.isOn(uid, 'faith.quran.wordByWord'));
    const surahs = new Map((await this.db.quranSurah.findMany({ where: { number: { in: [...new Set(ayahs.map((a) => a.surah))] } } })).map((s) => [s.number, s]));
    const words = wbwOn ? await this.db.quranWord.findMany({ where: { OR: keys.filter((k) => surahs.get(k.surah)?.wbwEnabled) }, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }, { position: 'asc' }] }) : [];
    const wmap = new Map<string, typeof words>();
    for (const w of words) { const k = `${w.surah}:${w.ayah}`; wmap.set(k, [...(wmap.get(k) ?? []), w]); }
    const tafsirOn = await this.features.isOn(uid, 'faith.quran.tafsir');
    const notes = tafsirOn ? new Set((await this.db.tafsirNote.findMany({ where: { status: { in: SERVED }, OR: keys }, select: { surah: true, ayah: true } })).map((n) => `${n.surah}:${n.ayah}`)) : new Set<string>();
    return ayahs.map((a) => {
      const k = `${a.surah}:${a.ayah}`;
      return {
        key: k, surah: a.surah, ayah: a.ayah, arabic: a.arabic, page: a.page, juz: a.juz, hizb: a.hizb, version: a.version,
        translations: ids.map((id) => ({ id, language: all.find((t) => t.id === id)?.language, text: tmap.get(`${id}|${k}`) ?? '' })),
        ...(wbwOn ? { words: (wmap.get(k) ?? []).map((w) => ({ p: w.position, ar: w.arabic, tr: w.translit, bn: w.bn, en: w.en, root: w.root, v: w.version })) } : {}),
        tafsir: notes.has(k),
      };
    });
  }

  /** Approvals: two different approvers (faith reviewer or super admin); a licence and source are needed to publish. */
  approve(me: AuthUser, row: { approvals: unknown; licence?: string; sourceUrl?: string; byId?: string }) {
    if (!APPROVERS.includes(me.role)) throw new ForbiddenException('A faith reviewer or super admin must approve');
    const list = (Array.isArray(row.approvals) ? row.approvals : []) as Approval[];
    if (list.some((a) => a.id === me.id)) throw new BadRequestException('You already approved this. A second reviewer must approve.');
    if (row.byId && row.byId === me.id) throw new BadRequestException('The person who made the change cannot approve it.');
    if (row.licence !== undefined && (!row.licence?.trim() || !row.sourceUrl?.trim())) throw new BadRequestException('Add the licence and source URL first: unlicensed items cannot be published.');
    const approvals = [...list, { id: me.id, role: me.role, at: new Date().toISOString() }];
    return { approvals, publish: approvals.length >= 2 };
  }

  /** Spaced hifz: keep a Today task per active hifz item, due on its review date (stays until reviewed). */
  async syncHifzTask(uid: string, item: { id: string; surah: number; fromAyah: number; toAyah: number; nextReviewAt: Date; active: boolean }) {
    const s = await this.db.quranSurah.findUnique({ where: { number: item.surah } });
    const name = s?.name as any;
    const title = { en: `Revise today: ${name?.en ?? 'Surah'} ${item.fromAyah}-${item.toAyah}`, bn: `আজ রিভিশন: সূরা ${name?.bn ?? ''} ${bn(item.fromAyah)}–${bn(item.toAyah)}` };
    const existing = await this.db.userTask.findFirst({ where: { userId: uid, hifzId: item.id } });
    const data = { title, startDate: toDate(dstr(item.nextReviewAt)), active: item.active };
    if (existing) await this.db.userTask.update({ where: { id: existing.id }, data });
    else await this.db.userTask.create({ data: { userId: uid, hifzId: item.id, category: 'FAITH', icon: 'book', weight: 4, rrule: 'FREQ=DUE', ...data } });
  }
}

const bn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

@Controller('quran')
export class QuranController {
  constructor(private db: Db, private q: Quran, private features: Features, private days: DayService, private p2: P2) {}

  /** Editions, translations, reciters and display defaults, with attribution and review state. */
  @Feature('faith.quran.reader') @Get('config') async config() {
    const [edition, translations, reciters, display, sets] = await Promise.all([
      this.db.quranEdition.findFirst({ where: { isDefault: true }, select: { id: true, name: true, source: true, sourceUrl: true, licence: true, status: true, approvals: true } }),
      this.db.quranTranslation.findMany({ where: { enabled: true, status: { in: SERVED } }, orderBy: { sortOrder: 'asc' }, select: { id: true, language: true, name: true, translator: true, source: true, sourceUrl: true, licence: true, isDefault: true, status: true } }),
      this.db.reciter.findMany({ where: { enabled: true, status: { in: SERVED } }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, style: true, baseUrl: true, source: true, sourceUrl: true, isDefault: true, status: true } }),
      this.db.appConfig.findUnique({ where: { key: 'quran.display' } }),
      this.db.quranWordSet.findMany({ where: { status: { in: SERVED } }, select: { id: true, name: true, source: true, sourceUrl: true, status: true } }),
    ]);
    const pending = (s?: string) => s !== 'PUBLISHED';
    return {
      edition: edition && { ...edition, pendingReview: pending(edition.status), approvals: undefined },
      translations: translations.map((t) => ({ ...t, pendingReview: pending(t.status) })),
      reciters: reciters.map((r) => ({ ...r, pendingReview: pending(r.status) })),
      wordSets: sets.map((w) => ({ ...w, pendingReview: pending(w.status) })),
      display: readerDisplay(display?.value),
    };
  }

  @Feature('faith.quran.reader') @Get('surahs') surahs() { return this.db.quranSurah.findMany({ orderBy: { number: 'asc' } }); }

  @Feature('faith.quran.reader') @Get('surahs/:n') async surah(@Uid() uid: string, @Param('n') n: string, @Query() q: { tr?: string; words?: string }) {
    const s = await this.db.quranSurah.findUnique({ where: { number: Number(n) } });
    if (!s) throw new NotFoundException('Surah not found');
    const [ayahs, marks, state] = await Promise.all([this.q.ayahs(uid, { surah: s.number }, q), this.db.quranBookmark.findMany({ where: { userId: uid, surah: s.number } }), this.db.userQuranState.findUnique({ where: { userId: uid } })]);
    return { ...s, ayahs, bookmarks: marks.map((m) => m.ayah), highlights: ((state?.highlights as any[]) ?? []).filter((h) => h.surah === s.number), notes: ((state?.notes as any[]) ?? []).filter((h) => h.surah === s.number), external: null };
  }
  @Feature('faith.quran.reader') @Get('juz/:j') async juz(@Uid() uid: string, @Param('j') j: string, @Query() q: { tr?: string; words?: string }) {
    return { juz: Number(j), ayahs: await this.q.ayahs(uid, { juz: Number(j) }, q) };
  }
  @Feature('faith.quran.mushaf') @Get('page/:p') async page(@Uid() uid: string, @Param('p') p: string, @Query() q: { tr?: string; words?: string }) {
    const n = Number(p);
    if (!(n >= 1 && n <= 604)) throw new BadRequestException('Page 1-604');
    return { page: n, of: 604, ayahs: await this.q.ayahs(uid, { page: n }, q) };
  }
  @Feature('faith.quran.wordByWord') @Get('words/:s/:a') async words(@Param('s') s: string, @Param('a') a: string) {
    const surah = await this.db.quranSurah.findUnique({ where: { number: Number(s) } });
    if (!surah?.wbwEnabled) return [];
    return this.db.quranWord.findMany({ where: { surah: Number(s), ayah: Number(a) }, orderBy: { position: 'asc' } });
  }
  @Feature('faith.quran.tafsir') @Get('tafsir/:s/:a') async tafsir(@Param('s') s: string, @Param('a') a: string) {
    const n = await this.db.tafsirNote.findFirst({ where: { surah: Number(s), ayah: Number(a), status: { in: SERVED } } });
    return n ? { text: n.text, source: n.source, pendingReview: n.status !== 'PUBLISHED' } : null;
  }

  /** Arabic (with or without harakat), Bangla and English translation text, and surah names. */
  @Feature('faith.quran.search') @Get('search') async search(@Query('q') raw = '') {
    const q = raw.trim();
    if (q.length < 2) return { surahs: [], ayahs: [] };
    const ar = /[؀-ۿ]/.test(q);
    const surahs = (await this.db.quranSurah.findMany()).filter((s) => [s.nameAr, (s.name as any)?.en, (s.name as any)?.bn, String(s.number)].some((x) => x && String(x).toLowerCase().includes(q.toLowerCase()))).slice(0, 10);
    const { byLang } = await this.q.defaults();
    let hits: { surah: number; ayah: number }[] = [];
    if (ar) hits = await this.db.quranAyah.findMany({ where: { plain: { contains: plainArabic(q) } }, select: { surah: true, ayah: true }, take: 50, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }] });
    else {
      const ids = [byLang('bn')?.id, byLang('en')?.id].filter(Boolean) as string[];
      hits = await this.db.quranTranslationText.findMany({ where: { translationId: { in: ids }, text: { contains: q, mode: 'insensitive' } }, select: { surah: true, ayah: true }, take: 50, distinct: ['surah', 'ayah'], orderBy: [{ surah: 'asc' }, { ayah: 'asc' }] });
    }
    const rows = hits.length ? await this.db.quranAyah.findMany({ where: { OR: hits.map((h) => ({ surah: h.surah, ayah: h.ayah })) }, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }] }) : [];
    const tr = rows.length ? await this.db.quranTranslationText.findMany({ where: { translationId: { in: [byLang('bn')?.id ?? '', byLang('en')?.id ?? ''] }, OR: rows.map((h) => ({ surah: h.surah, ayah: h.ayah })) } }) : [];
    return { surahs, ayahs: rows.map((r) => ({ surah: r.surah, ayah: r.ayah, arabic: r.arabic, bn: tr.find((t) => t.surah === r.surah && t.ayah === r.ayah && t.translationId === byLang('bn')?.id)?.text ?? '', en: tr.find((t) => t.surah === r.surah && t.ayah === r.ayah && t.translationId === byLang('en')?.id)?.text ?? '' })) };
  }

  // ---- personal: last read, highlights, notes, settings, khatm --------------------------------------------------------
  @Feature('faith.quran.reader') @Get('state') async state(@Uid() uid: string) {
    return (await this.db.userQuranState.findUnique({ where: { userId: uid } })) ?? { userId: uid, lastSurah: 1, lastAyah: 1, highlights: [], notes: [], khatms: 0, khatmLog: [], settings: {} };
  }
  @Feature('faith.quran.reader') @Post('state') async saveState(@Uid() uid: string, @Body() b: { lastSurah?: number; lastAyah?: number; settings?: Record<string, unknown> }) {
    const data: Record<string, unknown> = {};
    if (b.lastSurah) data.lastSurah = Number(b.lastSurah);
    if (b.lastAyah) data.lastAyah = Number(b.lastAyah);
    if (b.settings && typeof b.settings === 'object') data.settings = b.settings;
    return this.db.userQuranState.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
  }
  @Feature('faith.quran.bookmarks') @Post('highlights') async highlight(@Uid() uid: string, @Body() b: { surah: number; ayah: number; color?: string | null; note?: string | null }) {
    const cur = await this.state(uid) as any;
    const k = (x: any) => x.surah === Number(b.surah) && x.ayah === Number(b.ayah);
    const highlights = (cur.highlights as any[]).filter((x) => !k(x));
    if (b.color) highlights.push({ surah: Number(b.surah), ayah: Number(b.ayah), color: String(b.color).slice(0, 12) });
    const notes = (cur.notes as any[]).filter((x) => !k(x));
    if (b.note) notes.push({ surah: Number(b.surah), ayah: Number(b.ayah), text: String(b.note).slice(0, 2000), at: new Date().toISOString() });
    const data = { highlights: b.color !== undefined ? highlights : cur.highlights, notes: b.note !== undefined ? notes : cur.notes };
    await this.db.userQuranState.upsert({ where: { userId: uid }, create: { userId: uid, ...data }, update: data });
    return { ok: true };
  }
  @Feature('faith.quran.bookmarks') @Post('khatm') async khatm(@Uid() uid: string) {
    const cur = await this.state(uid) as any;
    const khatmLog = [...(cur.khatmLog as any[]), { at: new Date().toISOString() }];
    const row = await this.db.userQuranState.upsert({ where: { userId: uid }, create: { userId: uid, khatms: 1, khatmLog }, update: { khatms: { increment: 1 }, khatmLog } });
    return { khatms: row.khatms };
  }
  @Feature('faith.quran.bookmarks') @Get('bookmarks') async bookmarks(@Uid() uid: string) {
    const rows = await this.db.quranBookmark.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
    const names = new Map((await this.db.quranSurah.findMany({ where: { number: { in: rows.map((r) => r.surah) } } })).map((s) => [s.number, s.name]));
    return rows.map((r) => ({ ...r, name: names.get(r.surah) }));
  }
  @Feature('faith.quran.bookmarks') @Post('bookmarks') async mark(@Uid() uid: string, @Body() b: { surah: number; ayah: number }) {
    const key = { userId_surah_ayah: { userId: uid, surah: Number(b.surah), ayah: Number(b.ayah) } };
    await this.db.quranBookmark.upsert({ where: key, create: { userId: uid, surah: Number(b.surah), ayah: Number(b.ayah) }, update: {} });
    return { ok: true };
  }
  @Feature('faith.quran.bookmarks') @Delete('bookmarks/:surah/:ayah') async unmark(@Uid() uid: string, @Param('surah') surah: string, @Param('ayah') ayah: string) {
    await this.db.quranBookmark.deleteMany({ where: { userId: uid, surah: Number(surah), ayah: Number(ayah) } });
    return { ok: true };
  }

  // ---- reports: the user is thanked and later sees the fix, never who made it -----------------------------------------
  @Feature('faith.quran.report') @Post('reports') async report(@Uid() uid: string, @Body() b: { surah: number; ayah: number; wordPosition?: number; kind: string; message?: string }) {
    if (!REPORT_KINDS.includes(b.kind)) throw new BadRequestException('Unknown kind');
    if (!(await this.db.quranAyah.findUnique({ where: { surah_ayah: { surah: Number(b.surah), ayah: Number(b.ayah) } } }))) throw new NotFoundException('Ayah not found');
    const open = await this.db.quranReport.count({ where: { userId: uid, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    if (open >= 20) throw new BadRequestException('Thank you. You have sent many reports today; please try again tomorrow.');
    await this.db.quranReport.create({ data: { userId: uid, surah: Number(b.surah), ayah: Number(b.ayah), wordPosition: b.wordPosition ? Number(b.wordPosition) : null, kind: b.kind, message: String(b.message ?? '').slice(0, 1000) } });
    return { ok: true, message: { en: 'Thank you. Our reviewers will check it.', bn: 'ধন্যবাদ। আমাদের যাচাইকারীরা এটি দেখবেন।' } };
  }
  @Feature('faith.quran.report') @Get('reports/mine') async myReports(@Uid() uid: string) {
    const rows = await this.db.quranReport.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, surah: true, ayah: true, wordPosition: true, kind: true, status: true, reason: true, createdAt: true, resolvedAt: true, seenAt: true } });
    const fresh = rows.filter((r) => r.status !== 'OPEN' && !r.seenAt).map((r) => r.id);
    if (fresh.length) await this.db.quranReport.updateMany({ where: { id: { in: fresh } }, data: { seenAt: new Date() } });
    return rows;
  }

  // ---- hifz -----------------------------------------------------------------------------------------------------------
  @Feature('faith.quran.hifz') @Get('hifz') async hifz(@Uid() uid: string) {
    const items = await this.db.hifzItem.findMany({ where: { userId: uid, active: true }, orderBy: { nextReviewAt: 'asc' } });
    const names = new Map((await this.db.quranSurah.findMany()).map((s) => [s.number, s]));
    const now = Date.now();
    const suggest = JUZ_AMMA_ORDER.filter((n) => !items.some((i) => i.surah === n)).slice(0, 6).map((n) => ({ surah: n, name: names.get(n)?.name, ayahs: names.get(n)?.ayahs }));
    return { items: items.map((i) => ({ ...i, name: names.get(i.surah)?.name, due: i.nextReviewAt.getTime() <= now })), suggest };
  }
  @Feature('faith.quran.hifz') @Post('hifz') async addHifz(@Uid() uid: string, @Body() b: { surah: number; from?: number; to?: number }) {
    const s = await this.db.quranSurah.findUnique({ where: { number: Number(b.surah) } });
    if (!s) throw new NotFoundException('Surah not found');
    const from = Math.max(1, Number(b.from ?? 1)), to = Math.min(s.ayahs, Number(b.to ?? s.ayahs));
    if (from > to) throw new BadRequestException('Bad range');
    const item = await this.db.hifzItem.create({ data: { userId: uid, surah: s.number, fromAyah: from, toAyah: to, nextReviewAt: new Date() } });
    if (await this.features.isOn(uid, 'faith.quran.plans')) await this.q.syncHifzTask(uid, item);
    return item;
  }
  /** "মনে আছে" or "আবার" for a range: the next revision date moves and the Today task follows it. */
  @Feature('faith.quran.hifz') @Post('hifz/:id/review') async review(@Uid() uid: string, @Param('id') id: string, @Body() b: { result: 'REMEMBERED' | 'AGAIN'; ayahs?: Record<string, 'REMEMBERED' | 'AGAIN'> }) {
    const item = await this.db.hifzItem.findFirst({ where: { id, userId: uid } });
    if (!item) throw new NotFoundException('Not found');
    if (!['REMEMBERED', 'AGAIN'].includes(b.result)) throw new BadRequestException('Bad result');
    const n = hifzNext(item, b.result);
    const today = await this.p2.today(uid);
    const next = toDate(addDays(today, n.intervalDays));
    const history = [...(item.history as any[]), { at: new Date().toISOString(), result: b.result, ayahs: b.ayahs ?? null }].slice(-60);
    const row = await this.db.hifzItem.update({ where: { id }, data: { ...n, nextReviewAt: next, lastResult: b.result, history } });
    const task = await this.db.userTask.findFirst({ where: { userId: uid, hifzId: id } });
    let score = null;
    if (task && dstr(task.startDate) <= today) score = await this.days.log(uid, task.id, today, 'DONE');
    if (task) await this.q.syncHifzTask(uid, row);
    return { ...row, score, nextIn: n.intervalDays };
  }
  @Feature('faith.quran.hifz') @Delete('hifz/:id') async stopHifz(@Uid() uid: string, @Param('id') id: string) {
    await this.db.hifzItem.updateMany({ where: { id, userId: uid }, data: { active: false } });
    await this.db.userTask.updateMany({ where: { userId: uid, hifzId: id }, data: { active: false } });
    return { ok: true };
  }

  /** Ayah of the day / surah of the week, scheduled in admin (falls back to a rotating Juz Amma pick). */
  @Feature('faith.dailyVerse') @Get('today') async today(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const sched = await this.db.quranSchedule.findMany({ where: { date: { lte: toDate(today), gte: toDate(addDays(today, -6)) } }, orderBy: { date: 'desc' } });
    const ayah = sched.find((s) => s.kind === 'AYAH_OF_DAY' && dstr(s.date) === today);
    const surah = sched.find((s) => s.kind === 'SURAH_OF_WEEK');
    const day = Math.floor(toDate(today).getTime() / 86_400_000);
    const pick = ayah ?? { surah: JUZ_AMMA_ORDER[day % JUZ_AMMA_ORDER.length], ayah: 1, note: null };
    const rows = await this.q.ayahs(uid, { surah: pick.surah }, {});
    return { ayah: rows.find((r) => r.ayah === pick.ayah) ?? rows[0], note: (ayah as any)?.note ?? null, surahOfWeek: surah ? await this.db.quranSurah.findUnique({ where: { number: surah.surah } }) : null };
  }
}

// ---- Admin (/admin/quran) ------------------------------------------------------------------------------------------------

@FeatureExempt('admin or system')
@Roles(...ADMIN_ROLES, 'REVIEWER_FAITH')
@Controller('admin/quran')
export class QuranAdminController {
  constructor(private db: Db, private q: Quran) {}

  private audit(me: AuthUser, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
    return this.db.auditLog.create({ data: { actorId: me.id, action, entity, entityId, before: (before ?? undefined) as any, after: (after ?? undefined) as any } });
  }
  private canEdit(me: AuthUser) { if (!['ADMIN', 'SUPER_ADMIN', 'REVIEWER_FAITH'].includes(me.role)) throw new ForbiddenException('Faith reviewers and admins only'); }

  @Get() async overview() {
    const [editions, translations, wordSets, reciters, tafsir, reports, edits, surahs, display, schedule] = await Promise.all([
      this.db.quranEdition.findMany({ orderBy: { importedAt: 'asc' } }),
      this.db.quranTranslation.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.db.quranWordSet.findMany({ select: { id: true, name: true, source: true, sourceUrl: true, licence: true, status: true, approvals: true, count: true, importedAt: true } }),
      this.db.reciter.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.db.tafsirNote.groupBy({ by: ['status'], _count: { _all: true } }),
      this.db.quranReport.count({ where: { status: 'OPEN' } }),
      this.db.quranWordEdit.count({ where: { status: 'PENDING' } }),
      this.db.quranSurah.findMany({ select: { number: true, name: true, wbwEnabled: true }, orderBy: { number: 'asc' } }),
      this.db.appConfig.findUnique({ where: { key: 'quran.display' } }),
      this.db.quranSchedule.findMany({ where: { date: { gte: toDate(addDays(dstr(new Date()), -7)) } }, orderBy: { date: 'asc' } }),
    ]);
    const words = await this.db.quranWord.count();
    return { editions, translations, wordSets: wordSets.map((w) => ({ ...w })), words, reciters, tafsir, openReports: reports, pendingEdits: edits, surahs, display: readerDisplay(display?.value), schedule };
  }

  // Imports: { id, name, source, sourceUrl, licence, format: 'pipe' | 'json', content } -> DRAFT, counts and checksum checked.
  private rows(b: { format?: string; content: unknown }): AyahRow[] {
    if (typeof b.content === 'string' && (b.format ?? 'pipe') === 'pipe') return parsePipe(b.content);
    return parseJsonRows(typeof b.content === 'string' ? JSON.parse(b.content) : b.content);
  }
  private async perSurah() { return new Map((await this.db.quranSurah.findMany()).map((s) => [s.number, s.ayahs])); }

  @Post('editions') async importEdition(@Me() me: AuthUser, @Body() b: { id: string; name: any; source: string; sourceUrl: string; licence: string; format?: string; content: unknown }) {
    this.canEdit(me);
    if (!/^[a-z0-9-]{3,40}$/.test(b.id ?? '')) throw new BadRequestException('id: 3-40 lowercase letters, digits or -');
    if (await this.db.quranEdition.findUnique({ where: { id: b.id } })) throw new BadRequestException('That id exists');
    const rows = this.rows(b);
    const problems = verifyCounts(rows, await this.perSurah());
    if (problems.length) throw new BadRequestException(`Count check failed: ${problems.slice(0, 5).join('; ')}`);
    const sum = checksum(rows);
    await this.db.quranEdition.create({ data: { id: b.id, name: b.name ?? { en: b.id, bn: b.id }, source: b.source ?? '', sourceUrl: b.sourceUrl ?? '', licence: b.licence ?? '', checksum: sum, ayahCount: rows.length, status: 'DRAFT' } });
    for (let i = 0; i < rows.length; i += 1000) await this.db.quranEditionAyah.createMany({ data: rows.slice(i, i + 1000).map((r) => ({ editionId: b.id, ...r })) });
    await this.audit(me, 'import', 'quran-edition', b.id, null, { ayahs: rows.length, checksum: sum });
    return { ok: true, ayahs: rows.length, checksum: sum };
  }
  @Post('translations') async importTranslation(@Me() me: AuthUser, @Body() b: { id: string; language: string; name: any; translator: string; source: string; sourceUrl: string; licence: string; format?: string; content: unknown }) {
    this.canEdit(me);
    if (!/^[a-z0-9-]{3,40}$/.test(b.id ?? '')) throw new BadRequestException('id: 3-40 lowercase letters, digits or -');
    if (await this.db.quranTranslation.findUnique({ where: { id: b.id } })) throw new BadRequestException('That id exists');
    const rows = this.rows(b);
    const problems = verifyCounts(rows, await this.perSurah());
    if (problems.length) throw new BadRequestException(`Count check failed: ${problems.slice(0, 5).join('; ')}`);
    const order = await this.db.quranTranslation.count();
    await this.db.quranTranslation.create({ data: { id: b.id, language: b.language, name: b.name ?? { en: b.translator, bn: b.translator }, translator: b.translator ?? '', source: b.source ?? '', sourceUrl: b.sourceUrl ?? '', licence: b.licence ?? '', status: 'DRAFT', sortOrder: order, count: rows.length } });
    for (let i = 0; i < rows.length; i += 1000) await this.db.quranTranslationText.createMany({ data: rows.slice(i, i + 1000).map((r) => ({ translationId: b.id, ...r })) });
    await this.audit(me, 'import', 'quran-translation', b.id, null, { ayahs: rows.length });
    return { ok: true, ayahs: rows.length };
  }
  /** Word set: [{surah, ayah, position, arabic, translit, bn, en, root, lemma}]; applied to the live words on publish. */
  @Post('word-sets') async importWords(@Me() me: AuthUser, @Body() b: { id: string; name: any; source: string; sourceUrl: string; licence: string; content: unknown }) {
    this.canEdit(me);
    const list = (typeof b.content === 'string' ? JSON.parse(b.content) : b.content) as any[];
    if (!Array.isArray(list) || !list.length) throw new BadRequestException('content must be a list of words');
    const bad = list.filter((w) => !(w.surah >= 1 && w.surah <= 114 && w.ayah >= 1 && w.position >= 1 && w.arabic)).length;
    if (bad) throw new BadRequestException(`${bad} rows are missing surah, ayah, position or arabic`);
    const ayahs = new Set(list.map((w) => `${w.surah}:${w.ayah}`)).size;
    await this.db.quranWordSet.upsert({ where: { id: b.id }, create: { id: b.id, name: b.name ?? { en: b.id, bn: b.id }, source: b.source ?? '', sourceUrl: b.sourceUrl ?? '', licence: b.licence ?? '', status: 'DRAFT', count: list.length, staged: list }, update: { staged: list, count: list.length, status: 'DRAFT', approvals: [] } });
    await this.audit(me, 'import', 'quran-words', b.id, null, { words: list.length, ayahs });
    return { ok: true, words: list.length, ayahs };
  }
  @Post('reciters') async reciter(@Me() me: AuthUser, @Body() b: { id: string; name: any; style?: string; source: string; sourceUrl: string; licence: string; baseUrl: string; audio?: { surah: number; ayah: number; url: string; durationMs?: number }[]; timings?: { surah: number; ayah: number; wordPosition: number; startMs: number; endMs: number }[] }) {
    this.canEdit(me);
    if (!/^[a-z0-9-]{3,40}$/.test(b.id ?? '')) throw new BadRequestException('id: 3-40 lowercase letters, digits or -');
    if (!b.baseUrl?.includes('{sss}') && !b.audio?.length) throw new BadRequestException('Give a base URL with {sss}{aaa} or a list of uploaded audio files');
    const data = { name: b.name, style: b.style ?? 'MURATTAL', source: b.source ?? '', sourceUrl: b.sourceUrl ?? '', licence: b.licence ?? '', baseUrl: b.baseUrl ?? '' };
    const before = await this.db.reciter.findUnique({ where: { id: b.id } });
    await this.db.reciter.upsert({ where: { id: b.id }, create: { id: b.id, ...data, status: 'DRAFT', sortOrder: await this.db.reciter.count() }, update: { ...data, status: before?.status === 'PUBLISHED' ? 'DRAFT' : before?.status, approvals: [] } });
    if (b.audio?.length) { await this.db.reciterAudio.deleteMany({ where: { reciterId: b.id } }); await this.db.reciterAudio.createMany({ data: b.audio.map((x) => ({ reciterId: b.id, surah: Number(x.surah), ayah: Number(x.ayah), url: x.url, durationMs: x.durationMs ?? null })) }); }
    if (b.timings?.length) { await this.db.audioTiming.deleteMany({ where: { reciterId: b.id } }); for (let i = 0; i < b.timings.length; i += 2000) await this.db.audioTiming.createMany({ data: b.timings.slice(i, i + 2000).map((x) => ({ reciterId: b.id, ...x })) }); }
    await this.audit(me, before ? 'update' : 'create', 'reciter', b.id, before, data);
    return { ok: true };
  }

  /** Approve an import; the second approval publishes (edition: becomes the served text when set as default). */
  @Post(':kind/:id/approve') async approveItem(@Me() me: AuthUser, @Param('kind') kind: string, @Param('id') id: string) {
    const model = ({ editions: 'quranEdition', translations: 'quranTranslation', 'word-sets': 'quranWordSet', reciters: 'reciter' } as Record<string, string>)[kind];
    if (!model) throw new NotFoundException('Unknown kind');
    const m = (this.db as any)[model];
    const row = await m.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Not found');
    const { approvals, publish } = this.q.approve(me, row);
    const status = publish ? 'PUBLISHED' : row.status;
    await m.update({ where: { id }, data: { approvals, status, ...(model === 'quranWordSet' && publish ? { staged: null } : {}) } });
    if (publish && model === 'quranWordSet' && Array.isArray(row.staged)) {
      for (const w of row.staged as any[]) {
        const key = { surah_ayah_position: { surah: w.surah, ayah: w.ayah, position: w.position } };
        const data = { arabic: w.arabic, translit: w.translit ?? '', bn: w.bn ?? '', en: w.en ?? '', root: w.root ?? null, lemma: w.lemma ?? null, reviewedAt: new Date() };
        await this.db.quranWord.upsert({ where: key, create: { surah: w.surah, ayah: w.ayah, position: w.position, ...data }, update: { ...data, version: { increment: 1 } } });
      }
    }
    await this.audit(me, publish ? 'publish' : 'approve', model, id, { status: row.status }, { status, approvals: approvals.length });
    return { ok: true, status, approvals: approvals.length };
  }

  /** Set an edition as the served text (only published, licensed editions). Copies the text and bumps the version. */
  @Post('editions/:id/default') async setDefault(@Me() me: AuthUser, @Param('id') id: string) {
    if (me.role !== 'SUPER_ADMIN') throw new ForbiddenException('Super admin only');
    const e = await this.db.quranEdition.findUnique({ where: { id } });
    if (!e || e.status !== 'PUBLISHED') throw new BadRequestException('Only a published edition can be the default');
    const rows = await this.db.quranEditionAyah.findMany({ where: { editionId: id } });
    if (checksum(rows) !== e.checksum) throw new BadRequestException('Edition text does not match its checksum');
    for (const r of rows) await this.db.quranAyah.update({ where: { surah_ayah: { surah: r.surah, ayah: r.ayah } }, data: { arabic: r.text, plain: plainArabic(r.text), editionId: id, version: { increment: 1 } } });
    await this.db.quranEdition.updateMany({ data: { isDefault: false } });
    await this.db.quranEdition.update({ where: { id }, data: { isDefault: true, locked: true } });
    await this.audit(me, 'default', 'quran-edition', id, null, { ayahs: rows.length });
    return { ok: true };
  }
  @Post('integrity') check(@Me() me: AuthUser) { return this.q.integrity(me.id); }

  @Patch('translations/:id') async editTranslation(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { enabled?: boolean; isDefault?: boolean; sortOrder?: number; licence?: string; sourceUrl?: string }) {
    this.canEdit(me);
    const before = await this.db.quranTranslation.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Not found');
    if (b.isDefault) await this.db.quranTranslation.updateMany({ where: { language: before.language }, data: { isDefault: false } });
    const row = await this.db.quranTranslation.update({ where: { id }, data: { ...(b.enabled !== undefined ? { enabled: !!b.enabled } : {}), ...(b.isDefault !== undefined ? { isDefault: !!b.isDefault } : {}), ...(b.sortOrder !== undefined ? { sortOrder: Number(b.sortOrder) } : {}), ...(b.licence !== undefined ? { licence: b.licence } : {}), ...(b.sourceUrl !== undefined ? { sourceUrl: b.sourceUrl } : {}) } });
    await this.audit(me, 'update', 'quran-translation', id, before, row);
    return row;
  }
  @Patch('reciters/:id') async editReciter(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { enabled?: boolean; isDefault?: boolean; sortOrder?: number }) {
    this.canEdit(me);
    if (b.isDefault) await this.db.reciter.updateMany({ data: { isDefault: false } });
    const row = await this.db.reciter.update({ where: { id }, data: { ...(b.enabled !== undefined ? { enabled: !!b.enabled } : {}), ...(b.isDefault !== undefined ? { isDefault: !!b.isDefault } : {}), ...(b.sortOrder !== undefined ? { sortOrder: Number(b.sortOrder) } : {}) } });
    await this.audit(me, 'update', 'reciter', id, null, row);
    return row;
  }
  @Patch('surahs/:n') async surahWbw(@Me() me: AuthUser, @Param('n') n: string, @Body() b: { wbwEnabled: boolean }) {
    this.canEdit(me);
    const row = await this.db.quranSurah.update({ where: { number: Number(n) }, data: { wbwEnabled: !!b.wbwEnabled } });
    await this.audit(me, 'update', 'quran-surah', n, null, { wbwEnabled: row.wbwEnabled });
    return row;
  }
  @Post('display') async display(@Me() me: AuthUser, @Body() b: Record<string, unknown>) {
    this.canEdit(me);
    const allowed = ['view', 'fontSize', 'lineHeight', 'translation', 'wordByWord', 'autoScroll', 'premium', 'font'];
    const value = Object.fromEntries(Object.entries(b).filter(([k]) => allowed.includes(k)));
    const before = await this.db.appConfig.findUnique({ where: { key: 'quran.display' } });
    await this.db.appConfig.upsert({ where: { key: 'quran.display' }, create: { key: 'quran.display', value: value as any }, update: { value: { ...((before?.value as object) ?? {}), ...value } as any } });
    await this.audit(me, 'update', 'quran-display', 'display', before?.value, value);
    return { ok: true };
  }

  // ---- words: search, propose edits (two approvals before the app shows them), bulk find-and-fix ------------------------
  @Get('words') async findWords(@Query() q: { surah?: string; ayah?: string; q?: string; field?: string }) {
    const where: any = {};
    if (q.surah) where.surah = Number(q.surah);
    if (q.ayah) where.ayah = Number(q.ayah);
    if (q.q) { const f = ['bn', 'en', 'translit', 'arabic', 'root'].includes(q.field ?? '') ? q.field! : 'bn'; where[f] = { contains: q.q, mode: 'insensitive' }; }
    if (!Object.keys(where).length) throw new BadRequestException('Give a surah, ayah or search text');
    return this.db.quranWord.findMany({ where, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }, { position: 'asc' }], take: 300 });
  }
  @Post('words/:id/edit') async proposeEdit(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { bn?: string; en?: string; translit?: string; root?: string; lemma?: string; reason?: string; reportId?: string }) {
    this.canEdit(me);
    const w = await this.db.quranWord.findUnique({ where: { id } });
    if (!w) throw new NotFoundException('Word not found');
    const after = Object.fromEntries(Object.entries({ bn: b.bn, en: b.en, translit: b.translit, root: b.root, lemma: b.lemma }).filter(([, v]) => v !== undefined));
    if (!Object.keys(after).length) throw new BadRequestException('Nothing to change');
    const before = Object.fromEntries(Object.keys(after).map((k) => [k, (w as any)[k]]));
    return this.db.quranWordEdit.create({ data: { wordId: id, before, after, reason: b.reason ?? '', byId: me.id, reportId: b.reportId ?? null } });
  }
  /** Bulk find-and-fix in one field across many words: creates one pending edit per word (each needs two approvals). */
  @Post('words/bulk') async bulk(@Me() me: AuthUser, @Body() b: { field: 'bn' | 'en' | 'translit'; find: string; replace: string; surah?: number; reason?: string }) {
    this.canEdit(me);
    if (!['bn', 'en', 'translit'].includes(b.field) || !b.find) throw new BadRequestException('field and find are required');
    const words = await this.db.quranWord.findMany({ where: { [b.field]: { contains: b.find }, ...(b.surah ? { surah: Number(b.surah) } : {}) }, take: 1000 });
    for (const w of words) await this.db.quranWordEdit.create({ data: { wordId: w.id, before: { [b.field]: (w as any)[b.field] }, after: { [b.field]: (w as any)[b.field].split(b.find).join(b.replace ?? '') }, reason: b.reason ?? `Find "${b.find}" -> "${b.replace}"`, byId: me.id } });
    return { ok: true, edits: words.length };
  }
  @Get('edits') async edits(@Query('status') status = 'PENDING') {
    const rows = await this.db.quranWordEdit.findMany({ where: { status }, orderBy: { createdAt: 'asc' }, take: 300 });
    const words = new Map((await this.db.quranWord.findMany({ where: { id: { in: rows.map((r) => r.wordId) } } })).map((w) => [w.id, w]));
    return rows.map((r) => ({ ...r, word: words.get(r.wordId) ?? null }));
  }
  @Post('edits/:id/approve') async approveEdit(@Me() me: AuthUser, @Param('id') id: string) {
    const e = await this.db.quranWordEdit.findUnique({ where: { id } });
    if (!e || e.status !== 'PENDING') throw new NotFoundException('No pending edit');
    const { approvals, publish } = this.q.approve(me, { approvals: e.approvals, byId: e.byId });
    await this.db.quranWordEdit.update({ where: { id }, data: { approvals, ...(publish ? { status: 'APPLIED', decidedAt: new Date() } : {}) } });
    if (publish) {
      await this.db.quranWord.update({ where: { id: e.wordId }, data: { ...(e.after as object), version: { increment: 1 }, reviewedAt: new Date() } });
      if (e.reportId) await this.db.quranReport.updateMany({ where: { id: e.reportId }, data: { status: 'ACCEPTED', resolvedAt: new Date() } });
    }
    await this.audit(me, publish ? 'publish' : 'approve', 'quran-word-edit', id, e.before, e.after);
    return { ok: true, applied: publish };
  }
  @Post('edits/:id/reject') async rejectEdit(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { reason?: string }) {
    if (!APPROVERS.includes(me.role)) throw new ForbiddenException('A faith reviewer or super admin must decide');
    await this.db.quranWordEdit.update({ where: { id }, data: { status: 'REJECTED', decidedAt: new Date(), reason: b.reason ?? '' } });
    await this.audit(me, 'reject', 'quran-word-edit', id, null, { reason: b.reason });
    return { ok: true };
  }

  // ---- correction queue ----------------------------------------------------------------------------------------------
  @Get('reports') async reports(@Query('status') status = 'OPEN') {
    const rows = await this.db.quranReport.findMany({ where: { status }, orderBy: { createdAt: 'asc' }, take: 500, select: { id: true, surah: true, ayah: true, wordPosition: true, kind: true, message: true, status: true, reason: true, createdAt: true } });
    // grouped by ayah or word, as the reviewers work through them
    const groups = new Map<string, typeof rows>();
    for (const r of rows) { const k = `${r.surah}:${r.ayah}${r.wordPosition ? `:${r.wordPosition}` : ''}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
    return [...groups.entries()].map(([key, items]) => ({ key, count: items.length, kinds: [...new Set(items.map((i) => i.kind))], items }));
  }
  @Post('reports/:id/:decision') async decide(@Me() me: AuthUser, @Param('id') id: string, @Param('decision') decision: string, @Body() b: { reason?: string }) {
    this.canEdit(me);
    if (!['accept', 'reject'].includes(decision)) throw new BadRequestException('accept or reject');
    if (decision === 'reject' && !b.reason?.trim()) throw new BadRequestException('Give a reason to reject');
    const r = await this.db.quranReport.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Not found');
    // Accepting without an edit is for audio or translation issues fixed elsewhere; word fixes go through an edit with reportId.
    await this.db.quranReport.updateMany({ where: { surah: r.surah, ayah: r.ayah, wordPosition: r.wordPosition, kind: r.kind, status: 'OPEN' }, data: { status: decision === 'accept' ? 'ACCEPTED' : 'REJECTED', reason: b.reason ?? null, resolvedAt: new Date() } });
    await this.audit(me, decision, 'quran-report', id, null, { reason: b.reason });
    return { ok: true };
  }

  // ---- tafsir notes ---------------------------------------------------------------------------------------------------
  @Get('tafsir') tafsirList(@Query('surah') surah?: string) {
    return this.db.tafsirNote.findMany({ where: surah ? { surah: Number(surah) } : {}, orderBy: [{ surah: 'asc' }, { ayah: 'asc' }], take: 500 });
  }
  @Post('tafsir') async tafsirSave(@Me() me: AuthUser, @Body() b: { surah: number; ayah: number; text: { bn: string; en: string }; source: string }) {
    this.canEdit(me);
    if (!b.source?.trim()) throw new BadRequestException('A source is required');
    const key = { surah_ayah: { surah: Number(b.surah), ayah: Number(b.ayah) } };
    const before = await this.db.tafsirNote.findUnique({ where: key });
    // An edit goes back to draft: the app keeps showing nothing new until two approvals.
    const row = await this.db.tafsirNote.upsert({ where: key, create: { surah: Number(b.surah), ayah: Number(b.ayah), text: b.text, source: b.source, status: 'DRAFT' }, update: { text: b.text, source: b.source, status: 'DRAFT', approvals: [], version: { increment: 1 } } });
    await this.audit(me, before ? 'update' : 'create', 'tafsir', row.id, before, row);
    return row;
  }
  @Post('tafsir/:id/approve') async tafsirApprove(@Me() me: AuthUser, @Param('id') id: string) {
    const n = await this.db.tafsirNote.findUnique({ where: { id } });
    if (!n) throw new NotFoundException('Not found');
    const { approvals, publish } = this.q.approve(me, { approvals: n.approvals });
    await this.db.tafsirNote.update({ where: { id }, data: { approvals, ...(publish ? { status: 'PUBLISHED' } : {}) } });
    return { ok: true, published: publish };
  }

  // ---- content of the day ---------------------------------------------------------------------------------------------
  @Post('schedule') async schedule(@Me() me: AuthUser, @Body() b: { date: string; kind: 'AYAH_OF_DAY' | 'SURAH_OF_WEEK'; surah: number; ayah?: number; note?: any }) {
    this.canEdit(me);
    if (!['AYAH_OF_DAY', 'SURAH_OF_WEEK'].includes(b.kind)) throw new BadRequestException('Bad kind');
    const key = { date_kind: { date: toDate(b.date), kind: b.kind } };
    const data = { surah: Number(b.surah), ayah: Number(b.ayah ?? 1), note: b.note ?? null };
    return this.db.quranSchedule.upsert({ where: key, create: { date: toDate(b.date), kind: b.kind, ...data }, update: data });
  }
  @Delete('schedule/:id') async unschedule(@Me() me: AuthUser, @Param('id') id: string) { this.canEdit(me); await this.db.quranSchedule.delete({ where: { id } }); return { ok: true }; }
}

/** Reader defaults as the app reads them: translation is a mode (auto, bn, en, both, none), never a bare true/false. */
export function readerDisplay(v: unknown): Record<string, unknown> {
  const d = { ...((v && typeof v === 'object' ? v : {}) as Record<string, unknown>) };
  if (d.translation === true) d.translation = 'auto';
  else if (d.translation === false) d.translation = 'none';
  return d;
}
