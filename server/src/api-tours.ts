/**
 * Group tours (redesign Figma 77–86, Master Prompt H.4 and D.9).
 * A tour has a leader, members (people with or without an account), a day-by-day roadmap built from the place catalog,
 * a packing list, a group fund and shared expenses. The app never holds money: members pay the leader directly
 * (cash, bKash, Nagad, bank) and enter the transaction id; the leader or an admin confirms it. No card data is stored.
 * Confirmed contributions of members with an account also appear in that member's savings.
 */
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { L, Uid, addDays, dstr, need, toDate } from './common';
import { Ai } from './ai';
import { Db } from './db';
import { Feature } from './features';
import { P2 } from './p2';
import { tourPlaceFor } from './travel-places';

const P = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const T = (p: number) => (p / 100).toFixed(2);
const N = (v: unknown) => Number(v ?? 0);
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
const METHODS = ['CASH', 'BKASH', 'NAGAD', 'BANK'];
const KINDS = ['HOTEL', 'TRANSPORT', 'FOOD', 'TICKET', 'OTHER'];
const TIERS = ['SAVER', 'STANDARD', 'COMFORT'];
const TRANSPORT = ['BUS', 'TRAIN', 'PLANE', 'OWN'];
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX = 1_500_000;
/** Tier multiplies the place's base cost. */
const TIER_X: Record<string, number> = { SAVER: 0.75, STANDARD: 1, COMFORT: 1.6 };

type Spot = { title: L; sub?: L; kind: string; time: string; day?: number };
type Member = { id: string; userId: string | null; name: string; role: string };

/** Keywords → catalog tags, Bangla and English. */
const TAG_WORDS: [RegExp, string][] = [
  [/sea|beach|সমুদ্র|সাগর|বিচ/i, 'beach'],
  [/hill|mountain|পাহাড়|মেঘ|cloud/i, 'hill'],
  [/tea|চা|garden|বাগান/i, 'tea'],
  [/forest|jungle|বন|জঙ্গল|tiger|বাঘ/i, 'forest'],
  [/lake|river|নদী|হ্রদ|লেক|water|জল/i, 'water'],
  [/history|heritage|ইতিহাস|ঐতিহ্য/i, 'heritage'],
];
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bnNum = (v: number | string) => String(v).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** Pure: who owes whom, fewest transfers. Amounts in paisa. */
export function settle(balances: { id: string; net: number }[]) {
  const pos = balances.filter((b) => b.net > 0).map((b) => ({ ...b })).sort((a, b) => b.net - a.net);
  const neg = balances.filter((b) => b.net < 0).map((b) => ({ ...b, net: -b.net })).sort((a, b) => b.net - a.net);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < neg.length && j < pos.length) {
    const amt = Math.min(neg[i].net, pos[j].net);
    if (amt > 0) out.push({ from: neg[i].id, to: pos[j].id, amount: amt });
    neg[i].net -= amt; pos[j].net -= amt;
    if (neg[i].net === 0) i++;
    if (pos[j].net === 0) j++;
  }
  return out;
}

/** Pure: spread the place's spots over the tour's days (day 1 arrives, last day returns). */
export function buildRoadmap(spots: Spot[], days: number): { day: number; items: Spot[] }[] {
  const n = Math.max(1, Math.min(days, 14));
  const out = Array.from({ length: n }, (_, i) => ({ day: i + 1, items: [] as Spot[] }));
  const fixed = spots.filter((s) => s.day);
  const free = spots.filter((s) => !s.day);
  for (const s of fixed) out[Math.min(n, s.day!) - 1].items.push(s);
  free.forEach((s, k) => out[k % n].items.push(s));
  for (const d of out) d.items.sort((a, b) => a.time.localeCompare(b.time));
  return out;
}

const MAX_ADMINS = 2;

@Controller('tours')
export class ToursController {
  constructor(private db: Db, private p2: P2, private ai: Ai) {}

  // ---------- helpers ----------
  private async load(uid: string, id: string) {
    const t = await this.db.tour.findUnique({ where: { id }, include: { members: { orderBy: { createdAt: 'asc' } } } });
    const me = t?.members.find((m) => m.userId === uid);
    if (!t || !me) throw new NotFoundException('Tour not found');
    return { t, me, admin: me.role === 'LEADER' || me.role === 'ADMIN' };
  }
  private async adminOf(uid: string, id: string) {
    const x = await this.load(uid, id);
    if (!x.admin) throw new ForbiddenException('Only the leader or an admin can do this');
    return x;
  }
  private async notify(userIds: (string | null)[], title: L, body: L) {
    const ids = [...new Set(userIds.filter(Boolean) as string[])];
    if (ids.length) await this.db.notification.createMany({ data: ids.map((userId) => ({ userId, kind: 'TOUR', title, body })) });
  }
  private days(t: { startDate: Date; endDate: Date }) {
    return Math.round((t.endDate.getTime() - t.startDate.getTime()) / 86_400_000) + 1;
  }
  private async places(slugs: (string | null)[]) {
    const rows = await this.db.tourPlace.findMany({ where: { slug: { in: slugs.filter(Boolean) as string[] } } });
    return new Map(rows.map((p) => [p.slug, p]));
  }
  /** Fund totals in paisa per member. */
  private async fundOf(t: { id: string; perPersonCost: unknown; members: Member[] }) {
    const rows = await this.db.tourContribution.findMany({ where: { tourId: t.id }, orderBy: { paidAt: 'desc' }, select: { id: true, memberId: true, amount: true, method: true, trxId: true, status: true, paidAt: true, note: true, proofName: true } });
    const per = P(t.perPersonCost);
    const members = t.members.map((m) => {
      const mine = rows.filter((r) => r.memberId === m.id);
      const paid = mine.filter((r) => r.status === 'CONFIRMED').reduce((s, r) => s + P(r.amount), 0);
      const pending = mine.filter((r) => r.status === 'PENDING').reduce((s, r) => s + P(r.amount), 0);
      return { id: m.id, name: m.name, role: m.role, userId: m.userId, paid, pending, due: Math.max(0, per - paid), status: paid >= per && per > 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID' };
    });
    const collected = members.reduce((s, m) => s + m.paid, 0);
    return { per, target: per * t.members.length, collected, pending: members.reduce((s, m) => s + m.pending, 0), members, rows };
  }
  private card(t: any, place: any, fund: { target: number; collected: number }, today: string) {
    const start = dstr(t.startDate);
    return {
      id: t.id, title: t.title, destination: t.destination, image: place?.image ?? null, placeSlug: t.placeSlug,
      startDate: start, endDate: dstr(t.endDate), days: this.days(t), status: t.status,
      daysLeft: Math.round((toDate(start).getTime() - toDate(today).getTime()) / 86_400_000),
      members: t.members.length, perPersonCost: N(t.perPersonCost),
      fund: { on: t.fundOn, target: N(T(fund.target)), collected: N(T(fund.collected)) },
    };
  }
  private placeOut(p: any, saved: Set<string>) {
    return { slug: p.slug, name: p.name, district: p.district, tags: p.tags, costFrom: p.costFrom, rating: p.rating, reviews: p.reviews, lat: p.lat, lng: p.lng, image: p.image, days: p.days, saved: saved.has(p.slug) };
  }

  // ---------- home, places, AI ----------
  /** Figma 77: stats, my tours, a few places. */
  @Feature('tours') @Get('home') async home(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const [tours, saves, places] = await Promise.all([
      this.db.tour.findMany({ where: { members: { some: { userId: uid } } }, include: { members: true }, orderBy: { startDate: 'asc' } }),
      this.db.tourSave.findMany({ where: { userId: uid } }),
      this.db.tourPlace.findMany({ orderBy: [{ sortOrder: 'asc' }, { rating: 'desc' }], take: 8 }),
    ]);
    const pm = await this.places(tours.map((t) => t.placeSlug));
    const saved = new Set(saves.map((s) => s.placeSlug));
    const upcoming = tours.filter((t) => t.status !== 'DONE' && dstr(t.endDate) >= today);
    const done = tours.filter((t) => t.status === 'DONE' || dstr(t.endDate) < today);
    const cards = [];
    for (const t of upcoming) cards.push(this.card(t, pm.get(t.placeSlug ?? ''), await this.fundOf(t), today));
    return {
      stats: { visited: new Set(done.map((t) => t.placeSlug ?? t.destination)).size, saved: saved.size, upcoming: upcoming.length },
      tours: cards,
      places: places.map((p) => this.placeOut(p, saved)),
    };
  }

  /** Figma 80: places for the map and list, filtered by tag or text. */
  @Feature('tours') @Get('places') async list(@Uid() uid: string, @Query('tag') tag?: string, @Query('q') q?: string, @Query('saved') onlySaved?: string) {
    const saves = await this.db.tourSave.findMany({ where: { userId: uid } });
    const saved = new Set(saves.map((s) => s.placeSlug));
    let rows = await this.db.tourPlace.findMany({ orderBy: [{ sortOrder: 'asc' }, { rating: 'desc' }] });
    if (tag && tag !== 'all') rows = rows.filter((p) => p.tags.includes(tag));
    if (onlySaved === '1') rows = rows.filter((p) => saved.has(p.slug));
    if (q?.trim()) {
      const s = q.trim().toLowerCase();
      rows = rows.filter((p) => JSON.stringify([p.name, p.district]).toLowerCase().includes(s));
    }
    return rows.map((p) => this.placeOut(p, saved));
  }

  @Feature('tours') @Get('places/:slug') async place(@Uid() uid: string, @Param('slug') slug: string) {
    const p = await this.db.tourPlace.findUnique({ where: { slug } });
    if (!p) throw new NotFoundException('Place not found');
    const s = await this.db.tourSave.findUnique({ where: { userId_placeSlug: { userId: uid, placeSlug: slug } } });
    return { ...this.placeOut(p, new Set(s ? [slug] : [])), spots: p.spots };
  }

  @Feature('tours') @Post('places/:slug/save') async save(@Uid() uid: string, @Param('slug') slug: string) {
    if (!(await this.db.tourPlace.findUnique({ where: { slug } }))) throw new NotFoundException('Place not found');
    const key = { userId_placeSlug: { userId: uid, placeSlug: slug } };
    if (await this.db.tourSave.findUnique({ where: key })) { await this.db.tourSave.delete({ where: key }); return { saved: false }; }
    await this.db.tourSave.create({ data: { userId: uid, placeSlug: slug } });
    return { saved: true };
  }

  /**
   * Figma 78: the planner chat. Picks up to 3 places from the catalog by the words, budget and days in the text
   * (rule-based, always works). With an AI key the reply line is written by the model; the options stay from the catalog.
   */
  @Feature('tours.ai') @Post('ai') async plan(@Uid() uid: string, @Body() b: { text?: string; people?: number }) {
    const text = clip(b?.text, 500);
    if (!text) throw new BadRequestException('Tell me where or how you want to travel');
    const lt = latin(text);
    const budget = Math.max(0, ...[...lt.matchAll(/(\d[\d,]{2,})/g)].map((m) => Number(m[1].replace(/,/g, ''))));
    const dm = lt.match(/(\d{1,2})\s*(day|days|দিন|রাত|night)/i);
    const days = dm ? Math.min(14, Number(dm[1])) : 0;
    const tags = TAG_WORDS.filter(([re]) => re.test(text)).map(([, t]) => t);
    const all = await this.db.tourPlace.findMany();
    const named = all.filter((p) => JSON.stringify(p.name).toLowerCase().split('"').some((w) => w.length > 2 && text.toLowerCase().includes(w)));
    const scored = all.map((p) => {
      let s = p.rating;
      if (named.includes(p)) s += 10;
      s += tags.filter((t) => p.tags.includes(t)).length * 3;
      if (budget) s += p.costFrom <= budget ? 2 : -3;
      if (days) s -= Math.abs(p.days - days) * 0.5;
      return { p, s };
    }).sort((a, b) => b.s - a.s).slice(0, 3);
    const saves = new Set((await this.db.tourSave.findMany({ where: { userId: uid } })).map((s) => s.placeSlug));
    const options = scored.map(({ p }, i) => {
      const d = days || p.days;
      const tier = budget && budget < p.costFrom ? 'SAVER' : i === 2 ? 'COMFORT' : 'STANDARD';
      const cost = Math.round((p.costFrom * TIER_X[tier] * d) / p.days / 100) * 100;
      return { ...this.placeOut(p, saves), days: d, tier, cost, why: (p.spots as Spot[]).slice(0, 3).map((s) => s.title) };
    });
    let reply: L = {
      en: `Here are ${options.length} plans that fit${budget ? ` about ৳${budget}` : ''}${days ? ` for ${days} days` : ''}. Open one to see the day-by-day roadmap.`,
      bn: `আপনার জন্য ${bnNum(options.length)}টি প্ল্যান${budget ? `, বাজেট প্রায় ৳${bnNum(budget)}` : ''}${days ? `, ${bnNum(days)} দিনের` : ''}। দিনভিত্তিক রোডম্যাপ দেখতে একটি খুলুন।`,
    };
    if (await this.ai.ready()) {
      const r = await this.ai.ask<{ en: string; bn: string }>({
        system: 'You are a friendly Bangladeshi travel planner inside the DayScore app. Write one or two short warm sentences introducing the given options. Do not invent prices or places beyond the list.',
        text: `User asked: ${text}\nOptions: ${options.map((o) => `${o.name.en} (${o.days} days, ~৳${o.cost} per person)`).join('; ')}`,
        schema: { type: 'object', properties: { en: { type: 'string' }, bn: { type: 'string' } }, required: ['en', 'bn'], additionalProperties: false },
        maxTokens: 400,
      });
      if (r?.en && r?.bn) reply = r;
    }
    return { reply, options, understood: { budget: budget || null, days: days || null, tags } };
  }

  // ---------- tours ----------
  /** Figma 79: a new tour. The leader is the creator; the roadmap is built from the place's spots. */
  @Feature('tours') @Post() async create(@Uid() uid: string, @Body() b: any) {
    need(b, 'destination', 'startDate', 'endDate');
    if (b.endDate < b.startDate) throw new BadRequestException('The tour ends before it starts');
    const place = b.placeSlug ? await this.db.tourPlace.findUnique({ where: { slug: b.placeSlug } }) : null;
    const me = await this.db.user.findUnique({ where: { id: uid }, select: { name: true, alias: true } });
    const days = Math.round((toDate(b.endDate).getTime() - toDate(b.startDate).getTime()) / 86_400_000) + 1;
    if (days > 30) throw new BadRequestException('A tour can be at most 30 days');
    const tier = TIERS.includes(b.tier) ? b.tier : 'STANDARD';
    const cost = N(b.perPersonCost) || (place ? Math.round((place.costFrom * TIER_X[tier] * days) / place.days / 100) * 100 : 0);
    const roadmap = place ? buildRoadmap(place.spots as Spot[], days) : Array.from({ length: Math.min(days, 14) }, (_, i) => ({ day: i + 1, items: [] }));
    const others: { name: string; userId?: string }[] = Array.isArray(b.members) ? b.members.slice(0, 30) : [];
    const friendIds = others.map((m) => m.userId).filter(Boolean) as string[];
    if (friendIds.length) {
      const ok = await this.db.friendship.count({ where: { userId: uid, friendId: { in: friendIds }, status: 'ACCEPTED' } });
      if (ok !== new Set(friendIds).size) throw new ForbiddenException('You can add only your friends by account');
    }
    const t = await this.db.tour.create({
      data: {
        leaderId: uid, title: clip(b.title, 80) || (place ? (place.name as L).bn : clip(b.destination, 80)), destination: clip(b.destination, 80), placeSlug: place?.slug ?? null, ...tourPlaceFor(clip(b.destination, 80), place?.slug, b),
        startDate: toDate(b.startDate), endDate: toDate(b.endDate), perPersonCost: String(cost), tier, transport: TRANSPORT.includes(b.transport) ? b.transport : 'BUS',
        prefs: Array.isArray(b.prefs) ? b.prefs.slice(0, 10).map((x: unknown) => clip(x, 30)) : [], fundOn: b.fundOn !== false,
        fundMonthly: b.fundMonthly ? String(N(b.fundMonthly)) : null, payNumber: clip(b.payNumber, 30) || null, payName: clip(b.payName, 60) || null,
        roadmap, packing: defaultPacking(place?.tags ?? []),
        members: { create: [{ userId: uid, name: me?.alias || me?.name || 'Me', role: 'LEADER' }, ...others.map((m) => ({ userId: m.userId ?? null, name: clip(m.name, 40) || '—' }))] },
      },
    });
    await this.notify(friendIds, { en: 'You were added to a tour', bn: 'আপনাকে একটি ট্যুরে যোগ করা হয়েছে' }, { en: t.title, bn: t.title });
    return this.detail(uid, t.id);
  }

  /** Figma 81: one tour with roadmap, members, packing and fund summary. */
  @Feature('tours') @Get(':id') async detail(@Uid() uid: string, @Param('id') id: string) {
    const { t, me, admin } = await this.load(uid, id);
    const today = await this.p2.today(uid);
    const place = t.placeSlug ? await this.db.tourPlace.findUnique({ where: { slug: t.placeSlug } }) : null;
    const fund = await this.fundOf(t);
    const spots = ((t.roadmap as { items: Spot[] }[] | null) ?? []).reduce((s, d) => s + d.items.filter((i) => i.kind === 'SEE').length, 0);
    const photos = await this.db.tourPhoto.count({ where: { tourId: id } });
    return {
      ...this.card(t, place, fund, today), tier: t.tier, transport: t.transport, prefs: t.prefs, fundMonthly: t.fundMonthly ? N(t.fundMonthly) : null,
      payNumber: t.payNumber, payName: t.payName, roadmap: t.roadmap ?? [], packing: t.packing ?? [], spots, photos,
      place: place ? { slug: place.slug, name: place.name, district: place.district, lat: place.lat, lng: place.lng, rating: place.rating } : null,
      members: t.members.map((m) => ({ id: m.id, name: m.name, role: m.role, me: m.id === me.id, hasAccount: !!m.userId })),
      me: { memberId: me.id, role: me.role, admin },
    };
  }

  @Feature('tours') @Patch(':id') async update(@Uid() uid: string, @Param('id') id: string, @Body() b: any) {
    const { t, me } = await this.adminOf(uid, id);
    const data: Record<string, unknown> = {};
    if (b.title !== undefined) data.title = clip(b.title, 80);
    if (b.destination !== undefined) data.destination = clip(b.destination, 80);
    // A new destination, or a zone set by hand, moves the clock the trip days follow.
    if (b.destination !== undefined || b.timezone !== undefined) Object.assign(data, tourPlaceFor(clip(b.destination ?? t.destination, 80), t.placeSlug, b.timezone !== undefined ? b : { timezone: undefined }));
    if (b.startDate) data.startDate = toDate(b.startDate);
    if (b.endDate) data.endDate = toDate(b.endDate);
    if (b.perPersonCost !== undefined) data.perPersonCost = String(N(b.perPersonCost));
    if (TIERS.includes(b.tier)) data.tier = b.tier;
    if (TRANSPORT.includes(b.transport)) data.transport = b.transport;
    if (b.fundOn !== undefined) data.fundOn = !!b.fundOn;
    if (b.fundMonthly !== undefined) data.fundMonthly = b.fundMonthly ? String(N(b.fundMonthly)) : null;
    if (b.payNumber !== undefined) data.payNumber = clip(b.payNumber, 30) || null;
    if (b.payName !== undefined) data.payName = clip(b.payName, 60) || null;
    if (['PLANNING', 'CONFIRMED', 'DONE'].includes(b.status)) data.status = b.status;
    if (Array.isArray(b.roadmap)) data.roadmap = b.roadmap.slice(0, 30);
    if (Array.isArray(b.packing)) data.packing = b.packing.slice(0, 100);
    if (Array.isArray(b.prefs)) data.prefs = b.prefs.slice(0, 10).map((x: unknown) => clip(x, 30));
    // Only the leader may hand the roadmap back to the place's default.
    if (b.rebuild && me.role === 'LEADER' && t.placeSlug) {
      const place = await this.db.tourPlace.findUnique({ where: { slug: t.placeSlug } });
      if (place) data.roadmap = buildRoadmap(place.spots as Spot[], this.days({ startDate: (data.startDate as Date) ?? t.startDate, endDate: (data.endDate as Date) ?? t.endDate }));
    }
    await this.db.tour.update({ where: { id }, data });
    if (data.status === 'CONFIRMED' && t.status !== 'CONFIRMED') await this.notify(t.members.filter((m) => m.userId !== uid).map((m) => m.userId), { en: 'Tour confirmed', bn: 'ট্যুর নিশ্চিত হয়েছে' }, { en: t.title, bn: t.title });
    return this.detail(uid, id);
  }

  @Feature('tours') @Delete(':id') async remove(@Uid() uid: string, @Param('id') id: string) {
    const { me } = await this.load(uid, id);
    if (me.role !== 'LEADER') throw new ForbiddenException('Only the leader can delete the tour');
    await this.db.tourPhoto.deleteMany({ where: { tourId: id } });
    await this.db.tour.delete({ where: { id } });
    return { ok: true };
  }

  // ---------- members ----------
  @Feature('tours') @Post(':id/members') async addMember(@Uid() uid: string, @Param('id') id: string, @Body() b: { name?: string; userId?: string; role?: string }) {
    const { t } = await this.adminOf(uid, id);
    if (t.members.length >= 40) throw new BadRequestException('A tour can have at most 40 people');
    let name = clip(b?.name, 40);
    if (b?.userId) {
      const f = await this.db.friendship.findFirst({ where: { userId: uid, friendId: b.userId, status: 'ACCEPTED' } });
      if (!f) throw new ForbiddenException('You can add only your friends by account');
      if (t.members.some((m) => m.userId === b.userId)) throw new BadRequestException('Already in this tour');
      const u = await this.db.user.findUnique({ where: { id: b.userId }, select: { name: true, alias: true } });
      name = name || u?.alias || u?.name || '—';
      await this.notify([b.userId], { en: 'You were added to a tour', bn: 'আপনাকে একটি ট্যুরে যোগ করা হয়েছে' }, { en: t.title, bn: t.title });
    }
    if (!name) throw new BadRequestException('Write a name');
    await this.db.tourMember.create({ data: { tourId: id, userId: b?.userId ?? null, name, role: b?.role === 'ADMIN' ? 'ADMIN' : 'MEMBER' } });
    return this.detail(uid, id);
  }

  @Feature('tours') @Patch(':id/members/:mid') async editMember(@Uid() uid: string, @Param('id') id: string, @Param('mid') mid: string, @Body() b: { name?: string; role?: string }) {
    const { t, me } = await this.adminOf(uid, id);
    const m = t.members.find((x) => x.id === mid);
    if (!m) throw new NotFoundException('Member not found');
    const data: Record<string, unknown> = {};
    if (b?.name) data.name = clip(b.name, 40);
    if (b?.role && m.role !== 'LEADER') {
      if (me.role !== 'LEADER') throw new ForbiddenException('Only the leader can change roles');
      if (b.role === 'LEADER') {
        // Hand over leadership: the old leader becomes an admin.
        if (!m.userId) throw new BadRequestException('The leader needs an account');
        await this.db.tourMember.update({ where: { id: me.id }, data: { role: 'ADMIN' } });
        await this.db.tour.update({ where: { id }, data: { leaderId: m.userId } });
      }
      // Figma TP05: at most 2 admins, the leader included.
      if (b.role === 'ADMIN' && m.role === 'MEMBER' && t.members.filter((x) => x.role !== 'MEMBER').length >= MAX_ADMINS) throw new BadRequestException(`At most ${MAX_ADMINS} admins, the leader included`);
      data.role = ['LEADER', 'ADMIN', 'MEMBER'].includes(b.role) ? b.role : m.role;
    }
    await this.db.tourMember.update({ where: { id: mid }, data });
    return this.detail(uid, id);
  }

  @Feature('tours') @Delete(':id/members/:mid') async dropMember(@Uid() uid: string, @Param('id') id: string, @Param('mid') mid: string) {
    const { t, me, admin } = await this.load(uid, id);
    const m = t.members.find((x) => x.id === mid);
    if (!m) throw new NotFoundException('Member not found');
    if (m.role === 'LEADER') throw new BadRequestException('Hand over leadership first');
    if (!admin && m.id !== me.id) throw new ForbiddenException('Only the leader or an admin can remove people');
    const paid = await this.db.tourContribution.count({ where: { tourId: id, memberId: mid, status: 'CONFIRMED' } });
    if (paid && m.id === me.id) {
      // Figma TP01: leaving after paying keeps the record (as a name only) so an admin can settle the refund.
      await this.db.tourMember.update({ where: { id: mid }, data: { userId: null, role: 'MEMBER', name: clip(`${m.name} (চলে গেছেন)`, 40) } });
      await this.notify(t.members.filter((x) => x.role !== 'MEMBER').map((x) => x.userId), { en: 'Someone left the tour', bn: 'একজন ট্যুর থেকে বের হয়েছেন' }, { en: `${m.name} left ${t.title}. Settle their paid amount.`, bn: `${m.name} ${t.title} থেকে বের হয়েছেন। তাঁর দেওয়া টাকার হিসাব মেটান।` });
      return { ok: true, kept: true };
    }
    if (paid) throw new BadRequestException('This person has paid; settle with them first');
    await this.db.tourContribution.deleteMany({ where: { tourId: id, memberId: mid } });
    await this.db.tourMember.delete({ where: { id: mid } });
    return { ok: true };
  }

  // ---------- fund ----------
  /** Figma 82 (leader view) and 84 (my contribution). */
  @Feature('tours.fund') @Get(':id/fund') async fund(@Uid() uid: string, @Param('id') id: string) {
    const { t, me, admin } = await this.load(uid, id);
    const f = await this.fundOf(t);
    const names = new Map(t.members.map((m) => [m.id, m.name]));
    const mine = f.members.find((m) => m.id === me.id)!;
    const months = t.fundMonthly && N(t.fundMonthly) > 0 ? Math.ceil(mine.due / P(t.fundMonthly)) : null;
    return {
      tourId: id, title: t.title, admin, payNumber: t.payNumber, payName: t.payName, fundMonthly: t.fundMonthly ? N(t.fundMonthly) : null,
      perPerson: N(T(f.per)), target: N(T(f.target)), collected: N(T(f.collected)), pending: N(T(f.pending)),
      paidCount: f.members.filter((m) => m.status === 'PAID').length,
      members: f.members.map((m) => ({ id: m.id, name: m.name, role: m.role, me: m.id === me.id, hasAccount: !!m.userId, paid: N(T(m.paid)), pending: N(T(m.pending)), due: N(T(m.due)), status: m.status })),
      // Each admin sees every entry; members see only their own.
      contributions: f.rows.filter((r) => admin || r.memberId === me.id).slice(0, 50).map((r) => ({
        id: r.id, memberId: r.memberId, name: names.get(r.memberId) ?? '—', amount: N(r.amount), method: r.method, trxId: r.trxId, status: r.status, paidAt: r.paidAt, note: r.note, proof: !!r.proofName,
      })),
      me: { memberId: me.id, paid: N(T(mine.paid)), pending: N(T(mine.pending)), due: N(T(mine.due)), status: mine.status, monthsLeft: months, startDate: dstr(t.startDate) },
    };
  }

  /**
   * Figma 85 (admin records a payment, saved as CONFIRMED) and 84 "notify admin" (a member records their own, PENDING).
   * Money moves outside the app; this is only the record.
   */
  @Feature('tours.fund') @Post(':id/contributions') async contribute(@Uid() uid: string, @Param('id') id: string, @Body() b: { memberId?: string; amount: number; method?: string; trxId?: string; note?: string; paidAt?: string; proof?: { mime: string; data: string; name?: string } }) {
    const { t, me, admin } = await this.load(uid, id);
    const memberId = b?.memberId ?? me.id;
    const m = t.members.find((x) => x.id === memberId);
    if (!m) throw new NotFoundException('Member not found');
    if (!admin && memberId !== me.id) throw new ForbiddenException('You can only record your own payment');
    const amount = N(b?.amount);
    if (!(amount > 0) || amount > 10_000_000) throw new BadRequestException('Enter the amount');
    const method = METHODS.includes(String(b?.method)) ? String(b.method) : 'CASH';
    const trxId = clip(b?.trxId, 40) || null;
    if ((method === 'BKASH' || method === 'NAGAD') && !trxId && !admin) throw new BadRequestException('Enter the transaction ID');
    let proof: Buffer | null = null;
    if (b?.proof) {
      if (!IMG.includes(b.proof.mime)) throw new BadRequestException('Proof must be a photo');
      proof = Buffer.from(String(b.proof.data ?? ''), 'base64');
      if (!proof.length || proof.length > PHOTO_MAX) throw new BadRequestException('The photo is too big');
    }
    const status = admin ? 'CONFIRMED' : 'PENDING';
    const c = await this.db.tourContribution.create({
      data: {
        tourId: id, memberId, amount: String(amount), method, trxId, note: clip(b?.note, 200), paidAt: b?.paidAt ? new Date(b.paidAt) : new Date(),
        proof: proof ? new Uint8Array(proof) : null, proofName: proof ? clip(b.proof!.name, 80) || 'proof' : null,
        status, confirmedBy: admin ? uid : null, confirmedAt: admin ? new Date() : null,
      },
    });
    if (status === 'CONFIRMED') await this.toSavings(t, m, amount);
    else await this.notify(t.members.filter((x) => x.role !== 'MEMBER' && x.userId !== uid).map((x) => x.userId), { en: 'Payment to confirm', bn: 'পেমেন্ট যাচাই করুন' }, { en: `${m.name} says they paid ৳${amount}${trxId ? ` (TrxID ${trxId})` : ''}`, bn: `${m.name} ৳${amount} দিয়েছেন বলছেন${trxId ? ` (TrxID ${trxId})` : ''}` });
    return { id: c.id, status };
  }

  @Feature('tours.fund') @Post(':id/contributions/:cid/confirm') async confirm(@Uid() uid: string, @Param('id') id: string, @Param('cid') cid: string) {
    const { t } = await this.adminOf(uid, id);
    const c = await this.db.tourContribution.findFirst({ where: { id: cid, tourId: id } });
    if (!c) throw new NotFoundException('Payment not found');
    if (c.status === 'CONFIRMED') return { ok: true };
    await this.db.tourContribution.update({ where: { id: cid }, data: { status: 'CONFIRMED', confirmedBy: uid, confirmedAt: new Date() } });
    const m = t.members.find((x) => x.id === c.memberId);
    if (m) {
      await this.toSavings(t, m, N(c.amount));
      await this.notify([m.userId], { en: 'Payment confirmed', bn: 'পেমেন্ট নিশ্চিত হয়েছে' }, { en: `৳${N(c.amount)} for ${t.title}`, bn: `${t.title}: ৳${N(c.amount)}` });
    }
    return { ok: true };
  }

  @Feature('tours.fund') @Delete(':id/contributions/:cid') async dropContribution(@Uid() uid: string, @Param('id') id: string, @Param('cid') cid: string) {
    const { t, me, admin } = await this.load(uid, id);
    const c = await this.db.tourContribution.findFirst({ where: { id: cid, tourId: id } });
    if (!c) throw new NotFoundException('Payment not found');
    if (!admin && !(c.memberId === me.id && c.status === 'PENDING')) throw new ForbiddenException('Only the leader or an admin can remove this');
    await this.db.tourContribution.delete({ where: { id: cid } });
    const m = t.members.find((x) => x.id === c.memberId);
    if (c.status === 'CONFIRMED' && m) await this.toSavings(t, m, -N(c.amount));
    return { ok: true };
  }

  @Feature('tours.fund') @Get(':id/contributions/:cid/proof') async proof(@Uid() uid: string, @Param('id') id: string, @Param('cid') cid: string, @Res() res: Response) {
    const { me, admin } = await this.load(uid, id);
    const c = await this.db.tourContribution.findFirst({ where: { id: cid, tourId: id } });
    if (!c?.proof || (!admin && c.memberId !== me.id)) throw new NotFoundException('Not available');
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(Buffer.from(c.proof));
  }

  /** Remind unpaid members (or one member) who have an account. */
  @Feature('tours.fund') @Post(':id/remind') async remind(@Uid() uid: string, @Param('id') id: string, @Body() b: { memberId?: string; memberIds?: string[]; kind?: string }) {
    const { t } = await this.load(uid, id);
    if (b?.kind === 'SETTLE') {
      const m = t.members.find((x) => x.id === b.memberId);
      if (!m) throw new NotFoundException('Member not found');
      await this.notify([m.userId], { en: 'Tour split reminder', bn: 'ট্যুরের হিসাব মেটানোর রিমাইন্ডার' }, { en: `Please settle your share for ${t.title}`, bn: `${t.title}: আপনার ভাগের টাকা মিটিয়ে দিন` });
      return { sent: m.userId ? 1 : 0 };
    }
    const x = await this.adminOf(uid, id);
    const f = await this.fundOf(x.t);
    const targets = f.members.filter((m) => m.due > 0 && (b?.memberIds?.length ? b.memberIds.includes(m.id) : !b?.memberId || m.id === b.memberId));
    const ids = targets.map((m) => m.userId).filter(Boolean) as string[];
    for (const m of targets.filter((m) => m.userId)) {
      await this.notify([m.userId], { en: 'Tour fund reminder', bn: 'ট্যুর ফান্ড রিমাইন্ডার' }, { en: `৳${N(T(m.due))} left for ${t.title}${t.payNumber ? `. Pay ${t.payName ?? 'the leader'} at ${t.payNumber}` : ''}`, bn: `${t.title}: বাকি ৳${N(T(m.due))}${t.payNumber ? `। ${t.payName ?? 'লিডার'}কে ${t.payNumber} নম্বরে পাঠান` : ''}` });
    }
    return { sent: ids.length, withoutAccount: targets.length - ids.length };
  }

  /** H.4: a member's confirmed tour contributions show as a savings goal named after the tour. */
  private async toSavings(t: { id: string; title: string; perPersonCost: unknown; startDate: Date }, m: { userId: string | null }, amount: number) {
    if (!m.userId) return;
    const preset = `tour:${t.id}`;
    let g = await this.db.savingsGoal.findFirst({ where: { userId: m.userId, preset } });
    if (!g) g = await this.db.savingsGoal.create({ data: { userId: m.userId, title: `ট্যুর: ${t.title}`, target: String(N(t.perPersonCost)), deadline: t.startDate, preset, icon: 'plane' } });
    const today = await this.p2.today(m.userId);
    await this.db.savingsDeposit.create({ data: { userId: m.userId, goalId: g.id, amount: String(amount), date: toDate(today) } });
    await this.db.savingsGoal.update({ where: { id: g.id }, data: { saved: T(Math.max(0, P(g.saved) + P(amount))) } });
  }

  // ---------- expenses and split ----------
  @Feature('tours.split') @Get(':id/split') async split(@Uid() uid: string, @Param('id') id: string) {
    const { t, me } = await this.load(uid, id);
    const ex = await this.db.tourExpense.findMany({ where: { tourId: id }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    const ids = t.members.map((m) => m.id);
    const paid = new Map(ids.map((i) => [i, 0]));
    const share = new Map(ids.map((i) => [i, 0]));
    for (const e of ex) {
      const amt = P(e.amount);
      paid.set(e.paidById, (paid.get(e.paidById) ?? 0) + amt);
      const who = e.shareIds.filter((s) => ids.includes(s));
      const among = who.length ? who : ids;
      const each = Math.floor(amt / among.length);
      among.forEach((s, k) => share.set(s, (share.get(s) ?? 0) + each + (k < amt - each * among.length ? 1 : 0)));
    }
    const balances = t.members.map((m) => ({ id: m.id, name: m.name, paid: paid.get(m.id) ?? 0, share: share.get(m.id) ?? 0, net: (paid.get(m.id) ?? 0) - (share.get(m.id) ?? 0) }));
    const names = new Map(t.members.map((m) => [m.id, m.name]));
    const plan = settle(balances);
    const total = ex.reduce((s, e) => s + P(e.amount), 0);
    return {
      total: N(T(total)), perHead: N(T(Math.round(total / Math.max(1, ids.length)))),
      me: { memberId: me.id, get: N(T(plan.filter((p) => p.to === me.id).reduce((s, p) => s + p.amount, 0))), owe: N(T(plan.filter((p) => p.from === me.id).reduce((s, p) => s + p.amount, 0))) },
      balances: balances.map((b) => ({ ...b, paid: N(T(b.paid)), share: N(T(b.share)), net: N(T(b.net)) })),
      settle: plan.map((p) => ({ from: { id: p.from, name: names.get(p.from) }, to: { id: p.to, name: names.get(p.to) }, amount: N(T(p.amount)), mine: p.from === me.id || p.to === me.id })),
      expenses: ex.map((e) => ({ id: e.id, title: e.title, kind: e.kind, amount: N(e.amount), paidBy: { id: e.paidById, name: names.get(e.paidById) ?? '—' }, shares: e.shareIds.length || ids.length, date: dstr(e.date) })),
      members: t.members.map((m) => ({ id: m.id, name: m.name, me: m.id === me.id })),
    };
  }

  @Feature('tours.split') @Post(':id/expenses') async addExpense(@Uid() uid: string, @Param('id') id: string, @Body() b: { title: string; kind?: string; amount: number; paidById?: string; shareIds?: string[]; date?: string }) {
    const { t, me } = await this.load(uid, id);
    need(b, 'title');
    const amount = N(b.amount);
    if (!(amount > 0)) throw new BadRequestException('Enter the amount');
    const ids = new Set(t.members.map((m) => m.id));
    const paidById = b.paidById && ids.has(b.paidById) ? b.paidById : me.id;
    const e = await this.db.tourExpense.create({
      data: { tourId: id, title: clip(b.title, 80), kind: KINDS.includes(String(b.kind)) ? String(b.kind) : 'OTHER', amount: String(amount), paidById, shareIds: (b.shareIds ?? []).filter((s) => ids.has(s)), date: toDate(b.date ?? (await this.p2.today(uid))) },
    });
    return { id: e.id };
  }

  @Feature('tours.split') @Delete(':id/expenses/:eid') async dropExpense(@Uid() uid: string, @Param('id') id: string, @Param('eid') eid: string) {
    const { t, me, admin } = await this.load(uid, id);
    const e = await this.db.tourExpense.findFirst({ where: { id: eid, tourId: id } });
    if (!e) throw new NotFoundException('Expense not found');
    if (!admin && e.paidById !== me.id) throw new ForbiddenException('Only who paid or an admin can remove this');
    await this.db.tourExpense.delete({ where: { id: eid } });
    // Figma TP03: everyone's share changes, so the others hear about it.
    await this.notify(t.members.filter((m) => m.userId !== uid).map((m) => m.userId), { en: 'An expense was removed', bn: 'একটি খরচ মোছা হয়েছে' }, { en: `${t.title}: "${e.title}" (৳${N(e.amount)}) was removed. Shares were worked out again.`, bn: `${t.title}: "${e.title}" (৳${N(e.amount)}) মোছা হয়েছে। সবার ভাগ নতুন করে হিসাব হয়েছে।` });
    return { ok: true };
  }

  // ---------- memories ----------
  /** Figma 86: finished tours as albums, planned ones below, and totals. */
  @Feature('tours.memories') @Get('memories/all') async memories(@Uid() uid: string) {
    const today = await this.p2.today(uid);
    const tours = await this.db.tour.findMany({ where: { members: { some: { userId: uid } } }, include: { members: true }, orderBy: { startDate: 'desc' } });
    const pm = await this.places(tours.map((t) => t.placeSlug));
    const counts = await this.db.tourPhoto.groupBy({ by: ['tourId'], where: { tourId: { in: tours.map((t) => t.id) } }, _count: { _all: true } });
    const firsts = await Promise.all(tours.map((t) => this.db.tourPhoto.findFirst({ where: { tourId: t.id }, select: { id: true }, orderBy: { createdAt: 'asc' } })));
    const cnt = new Map(counts.map((c) => [c.tourId, c._count._all]));
    const spentRows = await this.db.tourExpense.groupBy({ by: ['tourId'], where: { tourId: { in: tours.map((t) => t.id) } }, _sum: { amount: true } });
    const spent = new Map(spentRows.map((r) => [r.tourId, N(r._sum.amount)]));
    const out = tours.map((t, i) => ({
      tags: pm.get(t.placeSlug ?? '')?.tags ?? [], spent: spent.get(t.id) ?? 0, perPersonCost: N(t.perPersonCost),
      id: t.id, title: t.title, destination: t.destination, image: pm.get(t.placeSlug ?? '')?.image ?? null, cover: firsts[i]?.id ?? null,
      startDate: dstr(t.startDate), endDate: dstr(t.endDate), days: this.days(t), members: t.members.length, photos: cnt.get(t.id) ?? 0,
      done: t.status === 'DONE' || dstr(t.endDate) < today,
    }));
    const done = out.filter((x) => x.done);
    return {
      stats: { tours: done.length, places: new Set(done.map((d) => d.destination)).size, days: done.reduce((s, d) => s + d.days, 0), photos: done.reduce((s, d) => s + d.photos, 0), spent: done.reduce((s, d) => s + (d.spent || d.perPersonCost * d.members), 0) },
      done, planned: out.filter((x) => !x.done).reverse(),
    };
  }

  @Feature('tours.memories') @Get(':id/photos') async photos(@Uid() uid: string, @Param('id') id: string) {
    await this.load(uid, id);
    const rows = await this.db.tourPhoto.findMany({ where: { tourId: id }, select: { id: true, userId: true, createdAt: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => ({ id: r.id, mine: r.userId === uid, createdAt: r.createdAt }));
  }

  @Feature('tours.memories') @Post(':id/photos') async addPhoto(@Uid() uid: string, @Param('id') id: string, @Body() b: { mime: string; data: string }) {
    await this.load(uid, id);
    if (!IMG.includes(b?.mime)) throw new BadRequestException('Only photos');
    const buf = Buffer.from(String(b.data ?? ''), 'base64');
    if (!buf.length || buf.length > PHOTO_MAX) throw new BadRequestException('The photo is too big');
    if ((await this.db.tourPhoto.count({ where: { tourId: id } })) >= 300) throw new BadRequestException('This album is full');
    const p = await this.db.tourPhoto.create({ data: { tourId: id, userId: uid, mime: b.mime, data: new Uint8Array(buf) } });
    return { id: p.id };
  }

  @Feature('tours.memories') @Get(':id/photos/:pid') async photo(@Uid() uid: string, @Param('id') id: string, @Param('pid') pid: string, @Res() res: Response) {
    await this.load(uid, id);
    const p = await this.db.tourPhoto.findFirst({ where: { id: pid, tourId: id } });
    if (!p) throw new NotFoundException('Not available');
    res.setHeader('Content-Type', p.mime);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(Buffer.from(p.data));
  }

  @Feature('tours.memories') @Delete(':id/photos/:pid') async dropPhoto(@Uid() uid: string, @Param('id') id: string, @Param('pid') pid: string) {
    const { admin } = await this.load(uid, id);
    const p = await this.db.tourPhoto.findFirst({ where: { id: pid, tourId: id }, select: { userId: true } });
    if (!p) throw new NotFoundException('Not available');
    if (p.userId !== uid && !admin) throw new ForbiddenException('Only who added it or an admin can remove it');
    await this.db.tourPhoto.delete({ where: { id: pid } });
    return { ok: true };
  }

  /** "Travel again": a copy of a tour with new dates, same members, no money. */
  @Feature('tours') @Post(':id/again') async again(@Uid() uid: string, @Param('id') id: string, @Body() b: { startDate?: string }) {
    const { t } = await this.load(uid, id);
    const today = await this.p2.today(uid);
    const start = b?.startDate ?? addDays(today, 30);
    const end = addDays(start, this.days(t) - 1);
    const copy = await this.db.tour.create({
      data: {
        leaderId: uid, title: t.title, destination: t.destination, placeSlug: t.placeSlug, timezone: t.timezone, lat: t.lat, lng: t.lng, startDate: toDate(start), endDate: toDate(end), perPersonCost: t.perPersonCost,
        tier: t.tier, transport: t.transport, prefs: t.prefs, fundOn: t.fundOn, fundMonthly: t.fundMonthly, payNumber: t.payNumber, payName: t.payName,
        roadmap: t.roadmap ?? undefined, packing: ((t.packing as { title: L }[] | null) ?? []).map((p) => ({ ...p, done: false })),
        members: { create: t.members.map((m) => ({ userId: m.userId, name: m.name, role: m.userId === uid ? 'LEADER' : m.role === 'LEADER' ? 'ADMIN' : m.role })) },
      },
    });
    return { id: copy.id };
  }
}

/** A starter packing list, with extras for the place's kind. */
export function defaultPacking(tags: string[]) {
  const it = (en: string, bn: string, group = 'ESSENTIAL') => ({ title: { en, bn }, group, done: false });
  const list = [
    it('National ID / passport', 'জাতীয় পরিচয়পত্র / পাসপোর্ট'), it('Phone charger & power bank', 'চার্জার ও পাওয়ার ব্যাংক'),
    it('Medicines', 'ওষুধ'), it('Cash and mobile wallet', 'নগদ টাকা ও মোবাইল ওয়ালেট'), it('Water bottle', 'পানির বোতল'),
    it('Clothes for each day', 'প্রতিদিনের কাপড়', 'CLOTHES'), it('Toothbrush & toiletries', 'টুথব্রাশ ও প্রসাধনী', 'CLOTHES'),
  ];
  if (tags.includes('beach')) list.push(it('Sunscreen & sunglasses', 'সানস্ক্রিন ও সানগ্লাস', 'EXTRA'), it('Sandals', 'স্যান্ডেল', 'EXTRA'));
  if (tags.includes('hill')) list.push(it('Warm layer', 'হালকা গরম কাপড়', 'EXTRA'), it('Good walking shoes', 'হাঁটার জুতা', 'EXTRA'));
  if (tags.includes('forest') || tags.includes('tea')) list.push(it('Insect repellent', 'মশা তাড়ানোর ক্রিম', 'EXTRA'), it('Raincoat', 'রেইনকোট', 'EXTRA'));
  return list;
}
