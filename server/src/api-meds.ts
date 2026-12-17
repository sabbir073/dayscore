import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, Res } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { Ai } from './ai';
import { DATE_RE, L, Roles, Uid, dstr, toDate } from './common';
import { Db } from './db';
import { Feature, FeatureExempt } from './features';
import { Integrations } from './integrations';
import { compile, daysLeft, parseSms, pillsNow, refillLine, runOutDate, shouldWarn, SmsPattern } from './med-rules';
import { P2 } from './p2';
import { dec, enc } from './sealed';

/**
 * Medicine assistant v2 and SMS money import (Phase 3 M34).
 * - The app never reads handwriting and never suggests a dose: medicines, counts and times are what the user typed.
 * - Prescription photos sit in PrivateBlob (kind RX, no expiry) and only their owner can open them.
 * - Interaction warnings work only with a licensed source the admin connects (integration drugData).
 * - SMS text is parsed and thrown away: only a hash of sender + TrxID is kept to stop a double import.
 */
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
const MAX_RX = 900_000;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
type Med = { name: string; strength?: string; howTaken?: string; days?: number };
const meds = (v: unknown): Med[] => (Array.isArray(v) ? v : []).slice(0, 20).map((m: any) => ({
  name: clip(m?.name, 80), strength: clip(m?.strength, 40), howTaken: clip(m?.howTaken, 120), days: Number.isFinite(+m?.days) && +m.days > 0 ? Math.min(365, Math.round(+m.days)) : undefined,
})).filter((m) => m.name);
const jsonOr = <T>(s: string, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };

@Injectable()
export class Meds implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Db) {}
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => { void this.refills().catch(() => undefined); }, 3600_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** Adults who share a family with the user (and have an account): the only people who can get a caregiver copy. */
  async caregiverChoices(uid: string) {
    const mine = await this.db.familyMember.findMany({ where: { userId: uid, leftAt: null }, select: { familyId: true } });
    if (!mine.length) return [];
    const rows = await this.db.familyMember.findMany({ where: { familyId: { in: mine.map((m) => m.familyId) }, leftAt: null, userId: { not: null }, role: { in: ['OWNER', 'ADULT'] } }, select: { userId: true, name: true } });
    const seen = new Map<string, string>();
    for (const r of rows) if (r.userId && r.userId !== uid && !seen.has(r.userId)) seen.set(r.userId, r.name);
    return [...seen].map(([userId, name]) => ({ userId, name }));
  }

  view(s: any, now = new Date()) {
    const st = { pillsLeft: s.pillsLeft, perDay: s.perDay, countedAt: s.countedAt, warnDays: s.warnDays, lastWarnAt: s.lastWarnAt, active: s.active };
    const d = daysLeft(st, now); const out = runOutDate(st, now);
    return { id: s.id, name: dec(s.nameEnc), perDay: s.perDay, pillsNow: pillsNow(st, now), daysLeft: d, runOut: out ? dstr(out) : null, low: d !== null && d <= s.warnDays,
      warnDays: s.warnDays, pharmacy: s.pharmacy, reminderId: s.reminderId, prescriptionId: s.prescriptionId, caregiverIds: s.caregiverIds, active: s.active, countedAt: s.countedAt };
  }

  /** Hourly: "৫ দিনে শেষ হবে" to the user (and the caregivers they chose), once per count. */
  async refills(now = new Date()) {
    const rows = await this.db.medicineStock.findMany({ where: { active: true, perDay: { gt: 0 } } });
    for (const s of rows) {
      if (!shouldWarn(s, now)) continue;
      const name = dec(s.nameEnc) || 'Medicine';
      const d = daysLeft(s, now) ?? 0;
      const line = refillLine(name, d);
      const pharmacy = s.pharmacy ? { en: ` Pharmacy: ${s.pharmacy}.`, bn: ` ফার্মেসি: ${s.pharmacy}।` } : { en: '', bn: '' };
      const body: L = { en: `Time to refill.${pharmacy.en}`, bn: `আবার কেনার সময় হয়েছে।${pharmacy.bn}` };
      const data = [{ userId: s.userId, kind: 'REFILL', title: line, body }];
      if (s.caregiverIds.length) {
        const ok = new Set((await this.caregiverChoices(s.userId)).map((c) => c.userId));
        const owner = await this.db.user.findUnique({ where: { id: s.userId }, select: { name: true } });
        for (const id of s.caregiverIds.filter((x) => ok.has(x))) {
          data.push({ userId: id, kind: 'REFILL_CARE', title: { en: `${owner?.name ?? ''}: ${line.en}`, bn: `${owner?.name ?? ''}: ${line.bn}` }, body: { en: 'You get this as their caregiver.', bn: 'আপনি যত্নকারী হিসেবে এটি পাচ্ছেন।' } });
        }
      }
      await this.db.notification.createMany({ data });
      await this.db.medicineStock.update({ where: { id: s.id }, data: { lastWarnAt: now } });
    }
  }
}

@Controller('health')
export class MedsController {
  constructor(private db: Db, private meds: Meds, private ai: Ai, private ints: Integrations, private p2: P2) {}

  // ---- prescription vault ---------------------------------------------------------------------------------------------

  private rxView(r: any) {
    return { id: r.id, doctor: r.doctor, date: dstr(r.date), medicines: jsonOr<Med[]>(dec(r.medsEnc), []), notes: dec(r.notesEnc), hasPhoto: !!r.photoKey, createdAt: r.createdAt };
  }
  private async savePhoto(uid: string, p?: { mime: string; data: string }) {
    if (!p?.data) return null;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(p.mime)) throw new BadRequestException('Photo type not allowed');
    const bytes = Buffer.from(String(p.data), 'base64');
    if (!bytes.length || bytes.length > MAX_RX) throw new BadRequestException('The photo is too big');
    return (await this.db.privateBlob.create({ data: { ownerKey: `rx:${uid}`, kind: 'RX', mime: p.mime, bytes } })).id;
  }

  @Feature('health.prescriptions') @Get('prescriptions') async rxList(@Uid() uid: string) {
    const rows = await this.db.prescription.findMany({ where: { userId: uid }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    return rows.map((r) => this.rxView(r));
  }
  @Feature('health.prescriptions') @Post('prescriptions') async rxAdd(@Uid() uid: string, @Body() b: { doctor?: string; date?: string; medicines?: Med[]; notes?: string; photo?: { mime: string; data: string } }) {
    const date = b.date && DATE_RE.test(b.date) ? b.date : await this.p2.today(uid);
    const photoKey = await this.savePhoto(uid, b.photo);
    const r = await this.db.prescription.create({ data: { userId: uid, doctor: clip(b.doctor, 80), date: toDate(date), medsEnc: enc(JSON.stringify(meds(b.medicines))), notesEnc: enc(clip(b.notes, 1000)), photoKey } });
    return this.rxView(r);
  }
  @Feature('health.prescriptions') @Patch('prescriptions/:id') async rxEdit(@Uid() uid: string, @Param('id') id: string, @Body() b: { doctor?: string; date?: string; medicines?: Med[]; notes?: string; photo?: { mime: string; data: string } | null }) {
    const r = await this.db.prescription.findFirst({ where: { id, userId: uid } });
    if (!r) throw new NotFoundException('Not found');
    const data: Record<string, unknown> = {};
    if (b.doctor !== undefined) data.doctor = clip(b.doctor, 80);
    if (b.date && DATE_RE.test(b.date)) data.date = toDate(b.date);
    if (b.medicines !== undefined) data.medsEnc = enc(JSON.stringify(meds(b.medicines)));
    if (b.notes !== undefined) data.notesEnc = enc(clip(b.notes, 1000));
    if (b.photo !== undefined) {
      if (r.photoKey) await this.db.privateBlob.deleteMany({ where: { id: r.photoKey, ownerKey: `rx:${uid}` } });
      data.photoKey = b.photo ? await this.savePhoto(uid, b.photo) : null;
    }
    return this.rxView(await this.db.prescription.update({ where: { id }, data }));
  }
  @Feature('health.prescriptions') @Delete('prescriptions/:id') async rxDelete(@Uid() uid: string, @Param('id') id: string) {
    const r = await this.db.prescription.findFirst({ where: { id, userId: uid } });
    if (!r) throw new NotFoundException('Not found');
    if (r.photoKey) await this.db.privateBlob.deleteMany({ where: { id: r.photoKey, ownerKey: `rx:${uid}` } });
    await this.db.prescription.delete({ where: { id } });
    await this.db.medicineStock.updateMany({ where: { userId: uid, prescriptionId: id }, data: { prescriptionId: null } });
    return { ok: true };
  }
  @Feature('health.prescriptions') @Get('prescriptions/:id/photo') async rxPhoto(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const r = await this.db.prescription.findFirst({ where: { id, userId: uid } });
    const blob = r?.photoKey ? await this.db.privateBlob.findFirst({ where: { id: r.photoKey, ownerKey: `rx:${uid}` } }) : null;
    if (!blob) throw new NotFoundException('No photo');
    res.setHeader('Content-Type', blob.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(Buffer.from(blob.bytes));
  }

  // ---- refill tracker -------------------------------------------------------------------------------------------------

  private async stockOf(uid: string, id: string) {
    const s = await this.db.medicineStock.findFirst({ where: { id, userId: uid } });
    if (!s) throw new NotFoundException('Not found');
    return s;
  }
  private async careIds(uid: string, ids: unknown) {
    if (!Array.isArray(ids)) return undefined;
    const ok = new Set((await this.meds.caregiverChoices(uid)).map((c) => c.userId));
    return [...new Set(ids.map(String))].filter((x) => ok.has(x));
  }
  private async syncReminder(uid: string, s: { id: string; reminderId: string | null }, name: string, times?: unknown) {
    if (!Array.isArray(times)) return s.reminderId;
    const t = [...new Set(times.map(String).filter((x) => TIME_RE.test(x)))].sort().slice(0, 6);
    if (!t.length) {
      if (s.reminderId) await this.db.reminder.deleteMany({ where: { id: s.reminderId, userId: uid } });
      return null;
    }
    if (s.reminderId && (await this.db.reminder.findFirst({ where: { id: s.reminderId, userId: uid } }))) {
      await this.db.reminder.update({ where: { id: s.reminderId }, data: { times: t, title: name, active: true } });
      return s.reminderId;
    }
    return (await this.db.reminder.create({ data: { userId: uid, area: 'HEALTH', kind: 'MEDICINE', title: name, times: t, refId: s.id } })).id;
  }

  @Feature('health.refills') @Get('stock') async stock(@Uid() uid: string) {
    const rows = await this.db.medicineStock.findMany({ where: { userId: uid }, orderBy: [{ active: 'desc' }, { createdAt: 'asc' }] });
    const rem = await this.db.reminder.findMany({ where: { userId: uid, id: { in: rows.map((r) => r.reminderId).filter(Boolean) as string[] } }, select: { id: true, times: true } });
    const times = new Map(rem.map((r) => [r.id, r.times]));
    return { items: rows.map((r) => ({ ...this.meds.view(r), times: (r.reminderId && times.get(r.reminderId)) || [] })), caregivers: await this.meds.caregiverChoices(uid) };
  }
  @Feature('health.refills') @Post('stock') async addStock(@Uid() uid: string, @Body() b: { name: string; perDay?: number; pillsLeft?: number; warnDays?: number; pharmacy?: string; times?: string[]; caregiverIds?: string[]; prescriptionId?: string }) {
    const name = clip(b?.name, 80);
    if (!name) throw new BadRequestException('Name is required');
    const perDay = Math.min(50, Math.max(0, Number(b.perDay ?? 1) || 0));
    const pills = Math.min(10000, Math.max(0, Number(b.pillsLeft ?? 0) || 0));
    if (b.prescriptionId && !(await this.db.prescription.findFirst({ where: { id: b.prescriptionId, userId: uid } }))) throw new NotFoundException('Prescription not found');
    const s = await this.db.medicineStock.create({ data: { userId: uid, nameEnc: enc(name)!, perDay, pillsLeft: pills, warnDays: Math.min(30, Math.max(1, Math.round(Number(b.warnDays ?? 5)))), pharmacy: clip(b.pharmacy, 120), prescriptionId: b.prescriptionId ?? null, caregiverIds: (await this.careIds(uid, b.caregiverIds)) ?? [] } });
    const reminderId = await this.syncReminder(uid, s, name, b.times);
    return this.meds.view(reminderId ? await this.db.medicineStock.update({ where: { id: s.id }, data: { reminderId } }) : s);
  }
  @Feature('health.refills') @Patch('stock/:id') async editStock(@Uid() uid: string, @Param('id') id: string, @Body() b: { name?: string; perDay?: number; warnDays?: number; pharmacy?: string; times?: string[]; caregiverIds?: string[]; active?: boolean }) {
    const s = await this.stockOf(uid, id);
    const data: Record<string, unknown> = {};
    const name = b.name !== undefined ? clip(b.name, 80) : dec(s.nameEnc);
    if (b.name !== undefined && name) data.nameEnc = enc(name);
    if (b.perDay !== undefined) {
      // Changing the daily rate starts a new count from today's estimate, so past days keep the old rate.
      data.pillsLeft = pillsNow(s, new Date()); data.countedAt = new Date();
      data.perDay = Math.min(50, Math.max(0, Number(b.perDay) || 0));
    }
    if (b.warnDays !== undefined) data.warnDays = Math.min(30, Math.max(1, Math.round(Number(b.warnDays))));
    if (b.pharmacy !== undefined) data.pharmacy = clip(b.pharmacy, 120);
    const care = await this.careIds(uid, b.caregiverIds);
    if (care) data.caregiverIds = care;
    if (b.active !== undefined) data.active = !!b.active;
    data.reminderId = await this.syncReminder(uid, s, name, b.times);
    if (b.active === false && s.reminderId) await this.db.reminder.updateMany({ where: { id: s.reminderId, userId: uid }, data: { active: false } });
    return this.meds.view(await this.db.medicineStock.update({ where: { id }, data }));
  }
  /** Recount: "I have 12 left now". */
  @Feature('health.refills') @Post('stock/:id/count') async count(@Uid() uid: string, @Param('id') id: string, @Body() b: { pillsLeft: number }) {
    const s0 = await this.stockOf(uid, id);
    const n = Number(b?.pillsLeft);
    if (!Number.isFinite(n) || n < 0 || n > 10000) throw new BadRequestException('Type how many are left');
    return this.meds.view(await this.db.medicineStock.update({ where: { id }, data: { pillsLeft: n, countedAt: new Date(), ...(s0.warnDays === 0 ? { warnDays: 5 } : {}) } }));
  }
  /** Bought more: adds to today's estimate. */
  @Feature('health.refills') @Post('stock/:id/refill') async refill(@Uid() uid: string, @Param('id') id: string, @Body() b: { added: number }) {
    const s = await this.stockOf(uid, id);
    const n = Number(b?.added);
    if (!Number.isFinite(n) || n <= 0 || n > 10000) throw new BadRequestException('Type how many you bought');
    return this.meds.view(await this.db.medicineStock.update({ where: { id }, data: { pillsLeft: pillsNow(s, new Date()) + n, countedAt: new Date(), active: true } }));
  }
  @Feature('health.refills') @Delete('stock/:id') async delStock(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.stockOf(uid, id);
    if (s.reminderId) await this.db.reminder.deleteMany({ where: { id: s.reminderId, userId: uid } });
    await this.db.medicineStock.delete({ where: { id } });
    return { ok: true };
  }

  /** Caregiver view: medicines that family members chose to share with me, while we are still in a family together. */
  @Feature('health.caregiver') @Get('care') async care(@Uid() uid: string) {
    const rows = await this.db.medicineStock.findMany({ where: { caregiverIds: { has: uid }, active: true } });
    const owners = [...new Set(rows.map((r) => r.userId))];
    const out: { userId: string; name: string; items: ReturnType<Meds['view']>[] }[] = [];
    for (const o of owners) {
      if (!(await this.meds.caregiverChoices(o)).some((c) => c.userId === uid)) continue;
      const u = await this.db.user.findUnique({ where: { id: o }, select: { name: true } });
      out.push({ userId: o, name: u?.name ?? '', items: rows.filter((r) => r.userId === o).map((r) => ({ ...this.meds.view(r), caregiverIds: [] })) });
    }
    return out;
  }

  // ---- interaction warnings (licensed source only) --------------------------------------------------------------------

  @Feature('health.interactions') @Post('interactions') async interactions(@Uid() uid: string, @Body() b: { names?: string[] }) {
    const c = await this.ints.get('drugData');
    if (!c?.ready) throw new BadRequestException('Interaction checks are not set up');
    let names = Array.isArray(b?.names) ? b.names.map((x) => clip(x, 80)).filter(Boolean) : [];
    if (!names.length) names = (await this.db.medicineStock.findMany({ where: { userId: uid, active: true } })).map((s) => dec(s.nameEnc)).filter(Boolean);
    names = [...new Set(names)].slice(0, 20);
    const note: L = { en: 'From a licensed drug database. Talk to your doctor or pharmacist before changing anything. DayScore never suggests a dose.', bn: 'লাইসেন্সকৃত ওষুধ-ডেটাবেস থেকে। কিছু বদলানোর আগে ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন। DayScore কখনো ডোজ বলে না।' };
    if (names.length < 2) return { names, interactions: [], note };
    try {
      // Contract for the connected source: POST {drugs: string[]} -> {interactions: [{drugs: [a, b], severity, description}]}
      const r = await fetch(c.values.apiUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${c.values.apiKey}` }, body: JSON.stringify({ drugs: names }), signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { interactions?: { drugs?: string[]; severity?: string; description?: string }[] };
      const interactions = (j.interactions ?? []).slice(0, 50).map((x) => ({ drugs: (x.drugs ?? []).map((d) => clip(d, 80)), severity: clip(x.severity, 20).toUpperCase() || 'UNKNOWN', description: clip(x.description, 600) }));
      return { names, interactions, source: c.values.provider ?? '', note };
    } catch {
      throw new BadRequestException('The interaction source did not answer. Try again later.');
    }
  }

  // ---- doctor visits --------------------------------------------------------------------------------------------------

  private visitView(v: any) {
    return { id: v.id, date: dstr(v.date), doctor: v.doctor, place: v.place, reason: dec(v.reasonEnc), questions: jsonOr<{ q: string; done?: boolean; answer?: string }[]>(dec(v.questionsEnc), []),
      notes: dec(v.notesEnc), nextVisit: v.nextVisit ? dstr(v.nextVisit) : null, prescriptionId: v.prescriptionId };
  }
  private qs(v: unknown) {
    return (Array.isArray(v) ? v : []).slice(0, 30).map((x: any) => ({ q: clip(typeof x === 'string' ? x : x?.q, 200), done: !!x?.done, answer: clip(x?.answer, 400) })).filter((x) => x.q);
  }
  @Feature('health.doctorVisits') @Get('visits') async visits(@Uid() uid: string) {
    return (await this.db.doctorVisit.findMany({ where: { userId: uid }, orderBy: { date: 'desc' } })).map((v) => this.visitView(v));
  }
  @Feature('health.doctorVisits') @Post('visits') async addVisit(@Uid() uid: string, @Body() b: Record<string, any>) {
    const date = typeof b?.date === 'string' && DATE_RE.test(b.date) ? b.date : await this.p2.today(uid);
    const v = await this.db.doctorVisit.create({ data: { userId: uid, date: toDate(date), doctor: clip(b.doctor, 80), place: clip(b.place, 120), reasonEnc: enc(clip(b.reason, 600)), questionsEnc: enc(JSON.stringify(this.qs(b.questions))), notesEnc: enc(clip(b.notes, 2000)),
      nextVisit: typeof b.nextVisit === 'string' && DATE_RE.test(b.nextVisit) ? toDate(b.nextVisit) : null, prescriptionId: (await this.ownRx(uid, b.prescriptionId)) ?? null } });
    return this.visitView(v);
  }
  private async ownRx(uid: string, id: unknown) {
    if (!id) return undefined;
    return (await this.db.prescription.findFirst({ where: { id: String(id), userId: uid } }))?.id ?? undefined;
  }
  @Feature('health.doctorVisits') @Patch('visits/:id') async editVisit(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    if (!(await this.db.doctorVisit.findFirst({ where: { id, userId: uid } }))) throw new NotFoundException('Not found');
    const data: Record<string, unknown> = {};
    if (typeof b.date === 'string' && DATE_RE.test(b.date)) data.date = toDate(b.date);
    if (b.doctor !== undefined) data.doctor = clip(b.doctor, 80);
    if (b.place !== undefined) data.place = clip(b.place, 120);
    if (b.reason !== undefined) data.reasonEnc = enc(clip(b.reason, 600));
    if (b.questions !== undefined) data.questionsEnc = enc(JSON.stringify(this.qs(b.questions)));
    if (b.notes !== undefined) data.notesEnc = enc(clip(b.notes, 2000));
    if (b.nextVisit !== undefined) data.nextVisit = typeof b.nextVisit === 'string' && DATE_RE.test(b.nextVisit) ? toDate(b.nextVisit) : null;
    if (b.prescriptionId !== undefined) data.prescriptionId = (await this.ownRx(uid, b.prescriptionId)) ?? null;
    return this.visitView(await this.db.doctorVisit.update({ where: { id }, data }));
  }
  @Feature('health.doctorVisits') @Delete('visits/:id') async delVisit(@Uid() uid: string, @Param('id') id: string) {
    await this.db.doctorVisit.deleteMany({ where: { id, userId: uid } });
    return { ok: true };
  }

  /**
   * Questions to ask the doctor. With the admin's AI key, drafted from what the user typed (only that text is sent);
   * otherwise picked from the reviewed list. Never a diagnosis, never a dose.
   */
  @Feature('health.doctorVisits') @Post('visits/questions') async questions(@Uid() uid: string, @Body() b: { reason?: string; topic?: string; lang?: string }) {
    const lang = b?.lang === 'en' ? 'en' : 'bn';
    const cfg = ((await this.db.appConfig.findUnique({ where: { key: 'health.visitQuestions' } }))?.value ?? {}) as Record<string, L[]>;
    const topic = b?.topic && cfg[b.topic] ? b.topic : 'general';
    const builtIn = [...(cfg[topic] ?? []), ...(topic === 'general' ? [] : (cfg.general ?? []).slice(0, 3))].map((x) => x[lang] || x.en);
    const reason = clip(b?.reason, 600);
    if (reason && (await this.ai.ready())) {
      const r = await this.ai.ask<{ questions: string[] }>({
        system: 'You help a patient in Bangladesh prepare for a doctor visit. Write short, plain questions the patient can ask the doctor. '
          + 'Never diagnose, never name or suggest a medicine or dose, never tell them to start or stop anything. If the text describes an emergency '
          + '(chest pain, trouble breathing, heavy bleeding, fainting, stroke signs), the first question must be "Should I go to the emergency room now?". '
          + `Write in ${lang === 'bn' ? 'Bangla (simple, everyday words)' : 'English'}. 5 to 8 questions.`,
        text: `Topic: ${topic}. What the patient wrote: ${reason}`,
        schema: { type: 'object', properties: { questions: { type: 'array', items: { type: 'string' } } }, required: ['questions'], additionalProperties: false },
        maxTokens: 1500,
      });
      const qs = (r?.questions ?? []).map((q) => clip(q, 200)).filter(Boolean).slice(0, 8);
      if (qs.length) return { source: 'ai', questions: qs };
    }
    return { source: 'list', questions: builtIn.slice(0, 8) };
  }
}

// ---- SMS money import -----------------------------------------------------------------------------------------------------

@Injectable()
export class SmsPatterns {
  private cache: { at: number; rows: SmsPattern[] } | null = null;
  constructor(private db: Db) {}
  async all() {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.rows;
    const rows = (await this.db.smsParsePattern.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } })) as unknown as SmsPattern[];
    this.cache = { at: Date.now(), rows };
    return rows;
  }
  clear() { this.cache = null; }
}

const smsHash = (uid: string, sender: string, trxId: string, amount: number, balance: number | null, date: string) =>
  createHash('sha256').update([uid, sender.toLowerCase(), trxId ? `t:${trxId.toUpperCase()}` : `a:${amount}:${balance ?? ''}:${date}`].join('|')).digest('hex');

@Controller('finance/sms')
export class SmsController {
  constructor(private db: Db, private pats: SmsPatterns, private p2: P2) {}

  @Feature('money.smsImport') @Get('senders') async senders() {
    const rows = await this.pats.all();
    return [...new Set(rows.map((r) => r.sender))];
  }

  /** Reads one SMS. The text is used here and dropped; it is never saved or logged. */
  @Feature('money.smsImport') @Post('parse') async parse(@Uid() uid: string, @Body() b: { text: string; sender?: string }) {
    const r = parseSms(String(b?.text ?? ''), await this.pats.all(), b?.sender);
    if (!r) return { ok: false };
    const date = await this.p2.today(uid);
    const accounts = await this.db.account.findMany({ where: { userId: uid, archived: false }, select: { id: true, name: true, kind: true } });
    const low = r.sender.toLowerCase();
    const account = accounts.find((a) => a.name.toLowerCase().includes(low) || low.includes(a.name.toLowerCase())) ?? null;
    const cash = accounts.find((a) => a.kind === 'CASH') ?? null;
    const cat = r.category ? await this.db.finCategory.findFirst({ where: { id: r.category, OR: [{ userId: null }, { userId: uid }] }, select: { id: true } }) : null;
    const dup = !!(await this.db.smsImport.findUnique({ where: { userId_hash: { userId: uid, hash: smsHash(uid, r.sender, r.trxId, r.amount, r.balance, date) } } }));
    return { ok: true, ...r, date, accountId: account?.id ?? null, toAccountId: r.txType === 'TRANSFER' ? cash?.id ?? null : null, categoryId: cat?.id ?? null, duplicate: dup };
  }

  /** One tap: books what the user confirmed (and may have corrected). */
  @Feature('money.smsImport') @Post('confirm') async confirm(@Uid() uid: string, @Body() b: { sender: string; txType: string; amount: number; fee?: number; balance?: number | null; trxId?: string; party?: string; label?: string; accountId?: string; toAccountId?: string; categoryId?: string; note?: string; date?: string; force?: boolean }) {
    const amount = Math.round(Number(b?.amount) * 100) / 100;
    if (!(amount > 0) || amount > 1e9) throw new BadRequestException('Check the amount');
    const type = ['INCOME', 'EXPENSE', 'TRANSFER'].includes(b.txType) ? (b.txType as 'INCOME' | 'EXPENSE' | 'TRANSFER') : null;
    if (!type) throw new BadRequestException('Pick income, spending or transfer');
    const date = b.date && DATE_RE.test(b.date) ? b.date : await this.p2.today(uid);
    const sender = clip(b.sender, 40);
    const fee = Math.max(0, Math.round(Number(b.fee ?? 0) * 100) / 100);
    const ids = [b.accountId, b.toAccountId].filter(Boolean) as string[];
    if (ids.length && (await this.db.account.count({ where: { userId: uid, id: { in: ids } } })) !== new Set(ids).size) throw new NotFoundException('Account not found');
    if (type === 'TRANSFER' && (!b.accountId || !b.toAccountId || b.accountId === b.toAccountId)) throw new BadRequestException('Pick both accounts for a transfer');
    if (b.categoryId && !(await this.db.finCategory.findFirst({ where: { id: b.categoryId, OR: [{ userId: null }, { userId: uid }] } }))) throw new NotFoundException('Category not found');
    const hash = smsHash(uid, sender, clip(b.trxId, 40), amount, b.balance ?? null, date);
    if (!b.force && (await this.db.smsImport.findUnique({ where: { userId_hash: { userId: uid, hash } } }))) throw new ConflictException('This SMS was already added');
    const note = clip(b.note, 200) || [sender, clip(b.label, 40), clip(b.party, 40)].filter(Boolean).join(' · ');
    const tags = ['sms'];
    const tx = await this.db.transaction.create({ data: {
      userId: uid, type, amount: String(amount), date: toDate(date), note, tags,
      accountId: b.accountId ?? null, toAccountId: type === 'TRANSFER' ? b.toAccountId : null,
      categoryId: type === 'TRANSFER' ? null : b.categoryId ?? (type === 'INCOME' ? 'cat_income-other' : 'cat_other'),
      fee: type === 'TRANSFER' && fee ? String(fee) : null,
    } });
    // A fee is a real cost. For a transfer the fee already leaves the account (Transaction.fee), as in the transfer screen.
    if (fee > 0) await this.db.transaction.create({ data: { userId: uid, type: 'EXPENSE', amount: String(fee), categoryId: 'cat_other', note: `${sender} fee`, date: tx.date, tags: ['fee', 'sms'], accountId: type === 'TRANSFER' ? null : b.accountId ?? null } });
    await this.db.smsImport.upsert({ where: { userId_hash: { userId: uid, hash } }, create: { userId: uid, hash, txId: tx.id }, update: { txId: tx.id } });
    return { ok: true, id: tx.id, date };
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN')
@Controller('admin/sms-patterns')
export class SmsAdminController {
  constructor(private db: Db, private pats: SmsPatterns) {}

  private check(b: Record<string, any>) {
    const re = compile(String(b.regex ?? ''));
    if (!re) throw new BadRequestException('The pattern does not compile');
    if (!/\(\?<amount2?>/.test(String(b.regex))) throw new BadRequestException('The pattern needs an (?<amount>…) group');
    if (b.txType && !['INCOME', 'EXPENSE', 'TRANSFER'].includes(b.txType)) throw new BadRequestException('Type is INCOME, EXPENSE or TRANSFER');
  }
  private data(b: Record<string, any>) {
    const d: Record<string, unknown> = {};
    if (b.sender !== undefined) d.sender = clip(b.sender, 40);
    if (b.senderIds !== undefined) d.senderIds = (Array.isArray(b.senderIds) ? b.senderIds : String(b.senderIds).split(',')).map((x: string) => clip(x, 30)).filter(Boolean).slice(0, 10);
    if (b.label !== undefined) d.label = { en: clip(b.label?.en, 60), bn: clip(b.label?.bn || b.label?.en, 60) };
    for (const k of ['txType', 'regex', 'example', 'category']) if (b[k] !== undefined) d[k] = clip(b[k], k === 'regex' ? 600 : 400);
    if (b.active !== undefined) d.active = !!b.active;
    if (b.sortOrder !== undefined) d.sortOrder = Math.round(Number(b.sortOrder) || 0);
    return d;
  }

  @Get() async list() {
    const rows = await this.db.smsParsePattern.findMany({ orderBy: [{ sortOrder: 'asc' }] });
    return rows.map((r) => {
      const hit = r.example ? parseSms(r.example, [r as unknown as SmsPattern]) : null;
      return { ...r, exampleOk: !!hit, compiles: !!compile(r.regex) };
    });
  }
  @Post() async add(@Body() b: Record<string, any>) {
    this.check(b);
    if (!clip(b.sender, 40)) throw new BadRequestException('Sender is required');
    const max = await this.db.smsParsePattern.aggregate({ _max: { sortOrder: true } });
    const r = await this.db.smsParsePattern.create({ data: { sender: '', label: { en: '', bn: '' }, txType: 'EXPENSE', regex: '', sortOrder: (max._max.sortOrder ?? 0) + 1, ...this.data(b) } as any });
    this.pats.clear();
    return r;
  }
  @Patch(':id') async edit(@Param('id') id: string, @Body() b: Record<string, any>) {
    const cur = await this.db.smsParsePattern.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException('Not found');
    this.check({ ...cur, ...b });
    const r = await this.db.smsParsePattern.update({ where: { id }, data: this.data(b) as any });
    this.pats.clear();
    return r;
  }
  @Delete(':id') async del(@Param('id') id: string) {
    await this.db.smsParsePattern.deleteMany({ where: { id } });
    this.pats.clear();
    return { ok: true };
  }
  /** Try a pasted SMS against every active pattern (or one unsaved pattern). Nothing is stored. */
  @Post('test') async test(@Body() b: { text: string; sender?: string; regex?: string; txType?: string }) {
    if (b.regex) {
      if (!compile(b.regex)) return { ok: false, error: 'The pattern does not compile' };
      const r = parseSms(b.text, [{ id: 'draft', sender: 'draft', senderIds: [], txType: b.txType ?? 'EXPENSE', regex: b.regex, label: {} }]);
      return r ? { ok: true, result: r } : { ok: false };
    }
    const r = parseSms(b.text, await this.pats.all(), b.sender);
    return r ? { ok: true, result: r } : { ok: false };
  }
}
