import { BadRequestException, Body, Controller, Delete, Get, Injectable, NotFoundException, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Ai } from './ai';
import { anchorsOf, place, timeOfDay } from './anchors';
import { logConsent } from './api-privacy';
import { L, Uid, addDays, dstr, toDate } from './common';
import { DayService } from './days';
import { Db } from './db';
import { Feature, Features } from './features';
import { Drug, Match, Schedule, adherence, baseGeneric, cleanSchedule, indexOf, match, norm, placeSlot } from './med-match';
import { daysLeft, pillsNow } from './med-rules';
import { P2 } from './p2';
import { dec, enc } from './sealed';

/**
 * M49 (Master F.4): medicines with a photo.
 * - The photo's printed text is read on the phone; a hard photo can be read by the AI helper, only with the person's yes.
 *   The AI only copies the printed words. It is never asked what the medicine is.
 * - The words are matched against the registered medicine list of Bangladesh (table Drug, DGDA registry). The person
 *   sees the best matches and confirms one. Nothing is saved before that.
 * - "What it is for" comes only from GenericInfo (admin-written lines) and the openFDA drug label (public domain).
 * - The app never proposes a dose. The timetable holds only the times the person picked; each time is a plan item,
 *   so reminders, done / skip with a reason, the score and the motivation room all work as for any other item.
 * - A medicine is one MedicineStock row (the same row the refill counter uses); the name stays sealed.
 */
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO = 600_000; // the phone compresses to about 150 KB (Part D.7)
const ASK: L = { en: 'Ask your doctor or pharmacist.', bn: 'ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।' };
const NO_DOSE: L = { en: 'DayScore never suggests a dose. Take it as your doctor or the label says.', bn: 'DayScore কখনো ডোজ বলে না। ডাক্তার বা লেবেল যেভাবে বলেছে সেভাবে খান।' };
const SLOT_NAME: Record<string, L> = { MORNING: { en: 'morning', bn: 'সকাল' }, NOON: { en: 'noon', bn: 'দুপুর' }, NIGHT: { en: 'night', bn: 'রাত' } };
/** Names the US label uses for generics that are called something else here. */
const US_NAME: Record<string, string> = { paracetamol: 'acetaminophen', salbutamol: 'albuterol', glibenclamide: 'glyburide', adrenaline: 'epinephrine', pethidine: 'meperidine', frusemide: 'furosemide', aciclovir: 'acyclovir', lignocaine: 'lidocaine' };

@Injectable()
export class MedBook {
  private cache?: { at: number; index: Map<string, Drug[]>; byId: Map<string, Drug> };
  constructor(private db: Db, private ai: Ai, private features: Features) {}

  /** The whole registry (about 39,000 rows) held in memory for an hour; a scan then takes a few milliseconds. */
  async book() {
    if (this.cache && Date.now() - this.cache.at < 3600_000) return this.cache;
    const rows = await this.db.drug.findMany({ select: { id: true, brand: true, form: true, genericRaw: true, company: true } });
    const index = indexOf(rows);
    const byId = new Map<string, Drug>();
    for (const list of index.values()) for (const d of list) byId.set(d.id, d);
    return (this.cache = { at: Date.now(), index, byId });
  }
  reset() { this.cache = undefined; }

  async info(generics: string[]) {
    const keys = [...new Set(generics.flatMap((g) => [g, baseGeneric(g), baseGeneric(g).split(' ')[0]]))];
    const rows = await this.db.genericInfo.findMany({ where: { key: { in: keys }, status: { not: 'HIDDEN' } } });
    return generics.map((g) => rows.find((r) => r.key === g) ?? rows.find((r) => r.key === baseGeneric(g)) ?? rows.find((r) => r.key === baseGeneric(g).split(' ')[0]) ?? null);
  }

  async view(m: Match | { drug: Drug }) {
    const d = m.drug, info = await this.info(d.generics);
    return {
      drugId: d.id, brand: d.brand, generic: d.generics.map((g, i) => (info[i]?.name as L | undefined)?.en ?? g.replace(/\b[a-z]/g, (c) => c.toUpperCase())).join(' + '),
      genericBn: info.every((x) => x) ? info.map((x) => (x!.name as L).bn).join(' + ') : null, strength: d.strength, form: d.form, company: d.company.split(',')[0].trim(),
      uses: info.filter(Boolean).map((x) => x!.uses as L), score: 'score' in m ? m.score : null,
    };
  }

  /** openFDA label excerpt for one generic, kept 90 days. Shown as it is (English) with "ask your doctor or pharmacist". */
  async label(generic: string): Promise<Record<string, string> | null> {
    const key = baseGeneric(generic);
    const row = await this.db.genericInfo.findUnique({ where: { key } });
    if (row?.labelAt && Date.now() - row.labelAt.getTime() < 90 * 86_400_000) return (row.label as Record<string, string> | null) ?? null;
    let label: Record<string, string> | null = null;
    try {
      const name = US_NAME[key] ?? key;
      const r = await fetch(`https://api.fda.gov/drug/label.json?search=openfda.generic_name:%22${encodeURIComponent(name)}%22&limit=1`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const x = ((await r.json()) as { results?: Record<string, string[]>[] }).results?.[0];
        const cut = (v?: string[]) => (v?.[0] ? v[0].replace(/\s+/g, ' ').trim().slice(0, 700) : '');
        if (x) label = { uses: cut(x.indications_and_usage ?? x.purpose), pregnancy: cut(x.pregnancy ?? x.pregnancy_or_breast_feeding), interactions: cut(x.drug_interactions), warnings: cut(x.boxed_warning ?? x.warnings ?? x.warnings_and_cautions), source: 'https://open.fda.gov/apis/drug/label/' };
      } else if (r.status !== 404) return null; // source down: try again next time
    } catch { return null; }
    const data = { label: (label ?? {}) as object, labelAt: new Date() };
    if (row) await this.db.genericInfo.update({ where: { key }, data });
    else await this.db.genericInfo.create({ data: { key, name: { en: key.replace(/\b[a-z]/g, (c) => c.toUpperCase()), bn: '' }, uses: { en: '', bn: '' }, status: 'DRAFT', ...data } });
    return label;
  }
}

@Controller('health/medicines')
export class MedPhotoController {
  constructor(private db: Db, private book: MedBook, private ai: Ai, private days: DayService, private p2: P2, private features: Features) {}

  private async own(uid: string, id: string) {
    const s = await this.db.medicineStock.findFirst({ where: { id, userId: uid } });
    if (!s) throw new NotFoundException('Medicine not found');
    return s;
  }

  /** One plan item per picked time. Named slots hang on the meal, so "after breakfast" follows the breakfast time. */
  private async syncTasks(uid: string, s: { id: string; nameEnc: string; strength: string; schedule: unknown; active: boolean }, today: string) {
    const sch = cleanSchedule(s.schedule);
    const prof = await this.db.profile.findUniqueOrThrow({ where: { userId: uid } });
    const a = anchorsOf(prof);
    const name = [dec(s.nameEnc), s.strength].filter(Boolean).join(' ');
    const start = sch.start ?? today;
    const until = sch.days ? addDays(start, sch.days - 1) : null;
    const old = await this.db.userTask.findMany({ where: { userId: uid, source: `med:${s.id}` } });
    const keep = new Set<string>();
    if (s.active) for (const slot of sch.slots) {
      const p = placeSlot(slot);
      const time = p.time ?? place(p.anchor, p.offsetMin, a);
      const food = slot.food === 'BEFORE' ? { en: ', before food', bn: ', খাবারের আগে' } : slot.food === 'AFTER' ? { en: ', after food', bn: ', খাবারের পরে' } : { en: '', bn: '' };
      const data = {
        title: { en: `Take ${name}${food.en}`, bn: `${name} খাওয়া${food.bn}` }, category: 'CUSTOM' as const, anchor: p.anchor, offsetMin: p.offsetMin, time, timeOfDay: timeOfDay(time) as any, weight: 8, icon: 'pill',
        rrule: `FREQ=DAILY${until ? `;UNTIL=${until.replace(/-/g, '')}` : ''}`, link: `/health/medicines/${s.id}`, active: true, remind: true, areaId: 'HEALTH',
      };
      const catalogId = `med:${s.id}:${slot.key}`;
      const row = old.find((t) => t.catalogId === catalogId);
      if (row) await this.db.userTask.update({ where: { id: row.id }, data });
      else await this.db.userTask.create({ data: { userId: uid, source: `med:${s.id}`, catalogId, startDate: toDate(start), ...data } });
      keep.add(catalogId);
    }
    // Times that were removed, and the single old item from before M49 ("med:<id>"), leave the plan; their history stays.
    const gone = old.filter((t) => t.active && !keep.has(t.catalogId ?? '')).map((t) => t.id);
    if (gone.length) await this.db.userTask.updateMany({ where: { id: { in: gone } }, data: { active: false } });
    if (keep.size) await this.db.userTask.updateMany({ where: { userId: uid, catalogId: `med:${s.id}`, active: true }, data: { active: false } });
    return { perDay: sch.slots.length, until };
  }

  private async card(uid: string, s: any, today: string, tasks?: Awaited<ReturnType<DayService['tasks']>>) {
    const sch = cleanSchedule(s.schedule);
    const day = tasks ?? (await this.days.tasks(uid, today));
    const st = { pillsLeft: s.pillsLeft, perDay: s.perDay, countedAt: s.countedAt, warnDays: s.warnDays, lastWarnAt: s.lastWarnAt, active: s.active };
    const left = daysLeft(st, new Date());
    const until = sch.days ? addDays(sch.start ?? dstr(s.createdAt), sch.days - 1) : null;
    return {
      id: s.id, name: dec(s.nameEnc), generic: dec(s.genericEnc ?? '') || null, strength: s.strength, form: s.form, drugId: s.drugId, hasPhoto: !!s.photoId, active: s.active,
      schedule: sch, until, ended: !!until && until < today,
      doses: sch.slots.map((slot) => {
        const t = day.find((x) => x.catalogId === `med:${s.id}:${slot.key}`);
        return { slot: slot.key, label: SLOT_NAME[slot.key] ?? null, food: slot.food ?? 'ANY', time: t?.time ?? slot.time ?? null, taskId: t?.id ?? null, status: !t ? 'OFF' : t.status === 'DONE' || t.status === 'DONE_LATE' ? 'TAKEN' : t.status === 'RESTED' ? 'SKIPPED' : 'PENDING' };
      }),
      pillsNow: s.warnDays === 0 && s.pillsLeft === 0 ? null : pillsNow(st, new Date()), daysLeft: s.warnDays === 0 ? null : left, low: s.warnDays > 0 && left !== null && left <= s.warnDays,
    };
  }

  private async stats(uid: string, ids: string[], today: string, days: number) {
    const from = addDays(today, -(days - 1));
    const tasks = await this.db.userTask.findMany({ where: { userId: uid, source: { in: ids.map((i) => `med:${i}`) } }, select: { id: true, source: true, startDate: true, rrule: true, active: true, createdAt: true } });
    const logs = await this.db.taskLog.findMany({ where: { userId: uid, userTaskId: { in: tasks.map((t) => t.id) }, date: { gte: toDate(from), lte: toDate(today) } }, select: { userTaskId: true, status: true, date: true, reason: true } });
    const out = new Map<string, ReturnType<typeof adherence>>();
    for (const id of ids) {
      const mine = tasks.filter((t) => t.source === `med:${id}`);
      let planned = 0;
      for (const t of mine) {
        const until = /UNTIL=(\d{8})/.exec(t.rrule)?.[1];
        const end = until ? `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6, 8)}` : today;
        const a = dstr(t.startDate) > from ? dstr(t.startDate) : from, b = end < today ? end : addDays(today, -1); // today is not "missed" yet
        if (t.active || logs.some((l) => l.userTaskId === t.id)) planned += Math.max(0, Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000) + 1);
      }
      const set = new Set(mine.map((t) => t.id));
      // Today counts only for what is already ticked or skipped; a time still to come is never shown as missed.
      out.set(id, adherence(logs.filter((l) => set.has(l.userTaskId) && l.status !== 'MOVED'), planned + logs.filter((l) => set.has(l.userTaskId) && dstr(l.date) === today && l.status !== 'MOVED').length));
    }
    return { per: out, logs, tasks };
  }

  @Feature('health.medicines') @Get() async list(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const rows = await this.db.medicineStock.findMany({ where: { userId: uid }, orderBy: [{ active: 'desc' }, { createdAt: 'asc' }] });
    // A course that ended yesterday stops by itself; the card stays under "finished".
    for (const s of rows) { const sch = cleanSchedule(s.schedule); if (s.active && sch.days && addDays(sch.start ?? dstr(s.createdAt), sch.days - 1) < today) { await this.db.medicineStock.update({ where: { id: s.id }, data: { active: false } }); s.active = false; } }
    const tasks = await this.days.tasks(uid, today);
    const { per } = await this.stats(uid, rows.map((r) => r.id), today, 30);
    const items = [];
    for (const s of rows) items.push({ ...(await this.card(uid, s, today, tasks)), adherence: per.get(s.id) ?? null });
    const all = adherence([], 0);
    for (const a of per.values()) { all.taken += a.taken; all.skipped += a.skipped; all.missed += a.missed; all.planned += a.planned; }
    all.percent = all.planned ? Math.round((all.taken / all.planned) * 100) : null;
    return { today, items, adherence: all, photo: await this.features.isOn(uid, 'health.medPhoto'), note: NO_DOSE };
  }

  /** Report card: the last `days` days across all medicines, and day by day for the small chart. */
  @Feature('health.medicines') @Get('adherence') async adherence(@Uid() uid: string, @Query('days') d?: string) {
    const days = Math.max(7, Math.min(90, Number(d) || 30));
    const today = await this.p2.today(uid);
    const rows = await this.db.medicineStock.findMany({ where: { userId: uid } });
    const { per, logs } = await this.stats(uid, rows.map((r) => r.id), today, days);
    const sum = adherence([], 0);
    for (const a of per.values()) { sum.taken += a.taken; sum.skipped += a.skipped; sum.missed += a.missed; sum.planned += a.planned; }
    sum.percent = sum.planned ? Math.round((sum.taken / sum.planned) * 100) : null;
    const byDay = Array.from({ length: Math.min(days, 14) }, (_, i) => { const date = addDays(today, -(Math.min(days, 14) - 1 - i)); const l = logs.filter((x) => dstr(x.date) === date); return { date, taken: l.filter((x) => x.status === 'DONE' || x.status === 'DONE_LATE').length, skipped: l.filter((x) => x.status === 'RESTED').length }; });
    const reasons: Record<string, number> = {};
    for (const l of logs) if (l.status === 'RESTED' && l.reason) reasons[l.reason] = (reasons[l.reason] ?? 0) + 1;
    return { days, has: rows.length > 0, ...sum, byDay, reasons, medicines: rows.map((r) => ({ id: r.id, name: dec(r.nameEnc), ...(per.get(r.id) ?? adherence([], 0)) })).filter((m) => m.planned > 0) };
  }

  /**
   * Step 2 and 3: the printed text (read on the phone) is matched to registered products. When the phone could not read
   * it and the person agreed, the AI helper copies the printed words from the photo; the same matcher then runs.
   */
  @Feature('health.medPhoto') @Post('scan') async scan(@Uid() uid: string, @Body() b: { text?: string; photo?: { mime: string; data: string }; consent?: boolean }) {
    let text = clip(b?.text, 2000), readBy: 'PHONE' | 'AI' | null = text ? 'PHONE' : null;
    const { index } = await this.book.book();
    let matches = text ? match(text, index, 5) : [];
    const aiOn = (await this.features.isOn(uid, 'health.medPhoto.ai')) && (await this.ai.ready());
    if (!matches.length && b?.photo?.data && aiOn) {
      if (!b.consent) return { text, readBy, matches: [], needConsent: true, note: { en: 'The phone could not read this photo. With your yes, the AI helper reads the printed words. The photo is not kept.', bn: 'ফোন ছবিটা পড়তে পারেনি। আপনি রাজি হলে AI সহকারী ছাপা লেখাগুলো পড়বে। ছবি রাখা হবে না।' } };
      if (!IMG.includes(b.photo.mime)) throw new BadRequestException('Only photos');
      if (Buffer.byteLength(b.photo.data, 'base64') > MAX_PHOTO) throw new BadRequestException('The photo is too big');
      const last = await this.db.consentLog.findFirst({ where: { userId: uid, kind: 'MED_PHOTO' }, orderBy: { createdAt: 'desc' } });
      if (!last?.granted) await logConsent(this.db, uid, 'MED_PHOTO', true);
      const r = await this.ai.ask<{ lines: string[] }>({
        system: 'You copy printed text from a photo of a medicine strip, box or prescription line. Return every printed word you can read, line by line, exactly as printed (brand name, generic name, strength, maker). '
          + 'Do not guess words you cannot read. Do not say what the medicine is, what it is for, or how to take it. If there is no medicine text, return an empty list.',
        text: 'Copy the printed text.', images: [{ mime: b.photo.mime, base64: b.photo.data }],
        schema: { type: 'object', properties: { lines: { type: 'array', items: { type: 'string' } } }, required: ['lines'], additionalProperties: false }, maxTokens: 400,
      });
      const lines = (r?.lines ?? []).map((x) => clip(x, 120)).filter(Boolean).slice(0, 20);
      if (lines.length) { text = lines.join('\n'); readBy = 'AI'; matches = match(text, index, 5); }
    }
    const out = [];
    for (const m of matches) out.push(await this.book.view(m));
    return {
      text, readBy, matches: out, needConsent: false,
      note: out.length ? { en: 'Pick the one that matches your pack. Nothing is saved until you confirm.', bn: 'আপনার প্যাকেটের সাথে যেটা মেলে সেটা বেছে নিন। নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।' }
        : { en: 'I could not find this medicine. Type the name printed on the pack.', bn: 'এই ওষুধটা খুঁজে পাইনি। প্যাকেটে লেখা নামটা টাইপ করুন।' },
    };
  }

  /** Typed name: the same list, by brand (starts with) or generic. */
  @Feature('health.medicines') @Get('search') async search(@Query('q') q?: string) {
    const text = norm(clip(q, 60)).replace(/[.%]/g, '');
    if (text.length < 2) return { matches: [] };
    const { index } = await this.book.book();
    const key = text.replace(/ /g, ''), first = text.split(' ')[0];
    const found: Drug[] = [];
    for (const [k, rows] of index) if (k === key || k === first || (key.length >= 3 && k.startsWith(key))) found.push(...rows);
    if (found.length < 8) for (const rows of index.values()) for (const d of rows) if (d.generics.some((g) => g.startsWith(text))) { found.push(d); if (found.length > 400) break; }
    const nums = new Set(text.match(/\d+(?:\.\d+)?/g) ?? []);
    const seen = new Set<string>(), out = [];
    found.sort((a, b) => Number(b.key === key || b.key === first) - Number(a.key === key || a.key === first) || Number(b.nums.some((n) => nums.has(n))) - Number(a.nums.some((n) => nums.has(n))) || Number(/^(tablet|capsule)$/i.test(b.form)) - Number(/^(tablet|capsule)$/i.test(a.form)) || a.brand.length - b.brand.length || a.brand.localeCompare(b.brand));
    for (const d of found) {
      const k = `${d.key}|${d.variant}|${d.nums.join('+')}|${norm(d.form)}`;
      if (seen.has(k)) continue;
      seen.add(k); out.push(await this.book.view({ drug: d }));
      if (out.length >= 12) break;
    }
    return { matches: out };
  }

  /**
   * Step 3 to 5: the person confirmed a product (or typed a name the list does not have) and picked the times.
   * The photo they took becomes the card picture.
   */
  @Feature('health.medicines') @Post() async add(@Uid() uid: string, @Body() b: { drugId?: string; name?: string; strength?: string; form?: string; photo?: { mime: string; data: string }; schedule?: unknown; pillsLeft?: number; confirmed?: boolean }) {
    if (!b?.confirmed) throw new BadRequestException('Confirm the medicine first');
    const drug = b.drugId ? (await this.book.book()).byId.get(b.drugId) : undefined;
    if (b.drugId && !drug) throw new NotFoundException('This medicine is not in the list');
    const name = drug ? drug.brand : clip(b.name, 80);
    if (!name) throw new BadRequestException('Name is required');
    const sch = cleanSchedule(b.schedule);
    const today = await this.p2.today(uid);
    sch.start = sch.start ?? today;
    let photoId: string | null = null;
    if (b.photo?.data) {
      if (!IMG.includes(b.photo.mime)) throw new BadRequestException('Only photos');
      const bytes = Buffer.from(String(b.photo.data), 'base64');
      if (!bytes.length || bytes.length > MAX_PHOTO) throw new BadRequestException('The photo is too big');
      photoId = (await this.db.privateBlob.create({ data: { ownerKey: `med:${uid}`, kind: 'MED', mime: b.photo.mime, bytes } })).id;
    }
    const pills = Number(b.pillsLeft);
    const counted = Number.isFinite(pills) && pills > 0;
    const s = await this.db.medicineStock.create({
      data: {
        userId: uid, nameEnc: enc(name)!, genericEnc: drug ? enc(drug.generics.map((g) => g.replace(/\b[a-z]/g, (c) => c.toUpperCase())).join(' + ')) : null, strength: drug ? drug.strength : clip(b.strength, 60), form: drug ? drug.form : clip(b.form, 40),
        drugId: drug?.id ?? null, photoId, schedule: sch as object, perDay: Math.max(1, sch.slots.length), pillsLeft: counted ? Math.min(10000, pills) : 0, warnDays: counted ? 5 : 0, // no count yet: no refill warning
      },
    });
    await this.syncTasks(uid, s, today);
    return this.card(uid, s, today);
  }

  @Feature('health.medicines') @Get(':id') async one(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.own(uid, id);
    const today = await this.p2.today(uid);
    const drug = s.drugId ? (await this.book.book()).byId.get(s.drugId) : undefined;
    const generics = drug?.generics ?? [];
    const info = await this.book.info(generics);
    const labelOn = await this.features.isOn(uid, 'health.medLabel');
    const labels = labelOn ? await Promise.all(generics.slice(0, 3).map((g) => this.book.label(g))) : [];
    const { hp } = await this.p2.conditions(uid);
    const pregnant = ['PREGNANT', 'BREASTFEEDING', 'TRYING'].includes(String((hp as any)?.pregnancy ?? ''));
    const { per, logs, tasks } = await this.stats(uid, [id], today, 30);
    const slotOf = new Map(tasks.map((t) => [t.id, t]));
    void slotOf;
    return {
      ...(await this.card(uid, s, today)), company: drug?.company ?? '',
      about: generics.map((g, i) => ({
        generic: (info[i]?.name as L | undefined) ?? { en: g.replace(/\b[a-z]/g, (c) => c.toUpperCase()), bn: '' }, uses: (info[i]?.uses as L | undefined)?.en ? info[i]!.uses : null, caution: info[i]?.caution ?? null,
        reviewed: !!info[i]?.reviewedAt, label: labels[i] && (labels[i]!.pregnancy || labels[i]!.interactions || labels[i]!.warnings || labels[i]!.uses) ? { ...labels[i], showPregnancy: pregnant && !!labels[i]!.pregnancy } : null,
      })),
      ask: ASK, note: NO_DOSE, source: drug ? { en: 'Name and strength from the DGDA medicine registry of Bangladesh.', bn: 'নাম ও মাত্রা বাংলাদেশের ঔষধ প্রশাসন অধিদপ্তরের (DGDA) নিবন্ধন তালিকা থেকে।' } : null,
      adherence: per.get(id) ?? null,
      history: logs.sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 30).map((l) => ({ date: dstr(l.date), status: l.status === 'RESTED' ? 'SKIPPED' : 'TAKEN', reason: l.reason })),
    };
  }

  @Feature('health.medicines') @Get(':id/photo') async photo(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const s = await this.own(uid, id);
    const blob = s.photoId ? await this.db.privateBlob.findFirst({ where: { id: s.photoId, ownerKey: `med:${uid}` } }) : null;
    if (!blob) throw new NotFoundException('No photo');
    res.setHeader('Content-Type', blob.mime); res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(Buffer.from(blob.bytes));
  }

  @Feature('health.medicines') @Patch(':id') async edit(@Uid() uid: string, @Param('id') id: string, @Body() b: { schedule?: unknown; active?: boolean; pillsLeft?: number; name?: string }) {
    const s = await this.own(uid, id);
    const today = await this.p2.today(uid);
    const data: Record<string, unknown> = {};
    if (b.schedule !== undefined) {
      const sch = cleanSchedule(b.schedule), old = cleanSchedule(s.schedule);
      sch.start = sch.start ?? old.start ?? today;
      data.schedule = sch as object;
      if (sch.slots.length !== s.perDay) { data.pillsLeft = pillsNow(s, new Date()); data.countedAt = new Date(); data.perDay = Math.max(1, sch.slots.length); }
    }
    if (b.active !== undefined) data.active = !!b.active;
    if (!s.drugId && b.name !== undefined && clip(b.name, 80)) data.nameEnc = enc(clip(b.name, 80));
    const pills = Number(b.pillsLeft);
    if (b.pillsLeft !== undefined && Number.isFinite(pills) && pills >= 0) { data.pillsLeft = Math.min(10000, pills); data.countedAt = new Date(); if (s.warnDays === 0) data.warnDays = 5; }
    const row = await this.db.medicineStock.update({ where: { id }, data });
    await this.syncTasks(uid, row, today);
    return this.card(uid, row, today);
  }

  /** Taken / skipped with a reason / undo for one time of today. It is the same tick as on the home list. */
  @Feature('health.medicines') @Post(':id/dose') async dose(@Uid() uid: string, @Param('id') id: string, @Body() b: { slot: string; status: 'TAKEN' | 'SKIPPED' | 'UNDO'; reason?: string }) {
    const s = await this.own(uid, id);
    const today = await this.p2.today(uid);
    const task = await this.db.userTask.findFirst({ where: { userId: uid, catalogId: `med:${id}:${clip(b?.slot, 12)}`, active: true } });
    if (!task) throw new NotFoundException('This time is not in the schedule');
    const reason = ['FORGOT', 'NOT_HOME', 'RAN_OUT', 'SIDE_EFFECT', 'DOCTOR_SAID', 'FELT_FINE', 'OTHER'].includes(String(b.reason)) ? String(b.reason) : 'OTHER';
    const score = await this.days.log(uid, task.id, today, b.status === 'TAKEN' ? 'DONE' : b.status === 'SKIPPED' ? 'RESTED' : 'PENDING', b.status === 'SKIPPED' ? reason : null);
    // Skipping because of a side effect or because the strip is empty is something to act on, never to hide.
    const tip: L | null = b.status !== 'SKIPPED' ? null : reason === 'SIDE_EFFECT' ? { en: 'Tell your doctor or pharmacist about the side effect before the next time.', bn: 'পরের বেলার আগে পার্শ্বপ্রতিক্রিয়ার কথা ডাক্তার বা ফার্মাসিস্টকে জানান।' }
      : reason === 'RAN_OUT' ? { en: 'I have put it on your list to buy.', bn: 'কেনার তালিকায় তুলে রেখেছি।' } : null;
    if (b.status === 'SKIPPED' && reason === 'RAN_OUT') await this.db.medicineStock.update({ where: { id }, data: { pillsLeft: 0, countedAt: new Date(), warnDays: s.warnDays || 5 } });
    return { card: await this.card(uid, await this.own(uid, id), today), score, tip };
  }

  @Feature('health.medicines') @Delete(':id') async remove(@Uid() uid: string, @Param('id') id: string) {
    const s = await this.own(uid, id);
    await this.db.userTask.updateMany({ where: { userId: uid, source: `med:${id}` }, data: { active: false } });
    if (s.reminderId) await this.db.reminder.deleteMany({ where: { id: s.reminderId, userId: uid } });
    if (s.photoId) await this.db.privateBlob.deleteMany({ where: { id: s.photoId, ownerKey: `med:${uid}` } });
    await this.db.medicineStock.delete({ where: { id } });
    return { ok: true };
  }
}
