import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ADMIN_ROLES, L, Public, Roles, Uid } from './common';
import { Feature, FeatureExempt } from './features';
import { Db } from './db';

const TYPES = ['INVITE', 'CIRCLE', 'SCORE', 'STREAK', 'WEEKLY', 'BOARD', 'BADGE', 'MILESTONE'];
/** 21.5: six free themes, premium ones need a paid plan. */
export const THEMES: Record<string, { bg: string; card: string; ink: string; accent: string; premium?: boolean }> = {
  light: { bg: '#F6F2FD', card: '#FFFFFF', ink: '#2B2340', accent: '#7656C9' },
  lavender: { bg: '#E9E0FB', card: '#FBF8FF', ink: '#2B2340', accent: '#5A3FA8' },
  sunrise: { bg: '#FFE7CF', card: '#FFF8F0', ink: '#3A2416', accent: '#E0702B' },
  mint: { bg: '#DDF3E8', card: '#F6FFFA', ink: '#163325', accent: '#2E8B5B' },
  sky: { bg: '#DCEBFB', card: '#F5FAFF', ink: '#142A40', accent: '#2F6DB5' },
  night: { bg: '#1E1830', card: '#2B2340', ink: '#F4F0FF', accent: '#B9A2F2' },
  gold: { bg: '#2A2213', card: '#3A2F18', ink: '#FFF6DE', accent: '#E8C25A', premium: true },
  ramadan: { bg: '#10243A', card: '#173352', ink: '#F2F7FF', accent: '#F2C14E', premium: true },
  galaxy: { bg: '#140F2E', card: '#221A4A', ink: '#F1ECFF', accent: '#8FD3FF', premium: true },
};
/** 21.18: the only payload keys a card may carry. Health, money, cycle, weight and faith details never go on a card. */
export const SAFE_KEYS = ['score', 'streak', 'days', 'rank', 'change', 'title', 'circle', 'code', 'badge', 'milestone', 'week', 'prayers'];
export function safePayload(p: Record<string, unknown> | undefined, faith: boolean) {
  const clip = (v: unknown) => typeof v === 'object' && v !== null ? { en: String((v as any).en ?? '').slice(0, 60), bn: String((v as any).bn ?? '').slice(0, 60) } : String(v).slice(0, 60);
  return Object.fromEntries(Object.entries(p ?? {}).filter(([k]) => SAFE_KEYS.includes(k) && (faith || k !== 'prayers')).map(([k, v]) => [k, clip(v)]));
}
const BOTS = /facebookexternalhit|facebot|whatsapp|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|skypeuripreview|googlebot|bingbot|embedly|pinterest|vkshare|redditbot|applebot/i;
let sharpLib: any;
function sharp() {
  if (!sharpLib) { process.env.FONTCONFIG_FILE ??= join(process.cwd(), 'data', 'fonts', 'fonts.conf'); sharpLib = require('sharp'); }
  return sharpLib;
}
const bnDigits = (s: string) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const STORE = process.env.PLAY_STORE_URL ?? 'https://play.google.com/store/apps/details?id=app.dayscore';

/** A small, fast landing page with Open Graph tags so links look good in Messenger, WhatsApp and Facebook. */
export const storeUrl = (code?: string) => `${STORE}${code ? `&referrer=${encodeURIComponent(`utm_source=share&code=${code}`)}` : ''}`;
function page(o: { title: string; desc: string; big?: string; code?: string; url: string; image?: string }) {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title><meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.desc)}"><meta property="og:url" content="${esc(o.url)}"><meta property="og:type" content="website">${o.image ? `<meta property="og:image" content="${esc(o.image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:image" content="${esc(o.image)}">` : ''}<meta name="twitter:card" content="${o.image ? 'summary_large_image' : 'summary'}">
<style>body{margin:0;font-family:system-ui,'Noto Sans Bengali',sans-serif;background:#F6F2FD;color:#2B2340;display:grid;place-items:center;min-height:100vh}
.c{background:#fff;border-radius:28px;padding:32px 28px;max-width:360px;width:calc(100% - 48px);text-align:center;box-shadow:0 10px 40px #7656c933}
.l{width:56px;height:56px;border-radius:18px;background:#7656C9;color:#fff;font-weight:800;font-size:26px;display:grid;place-items:center;margin:0 auto 12px}
h1{font-size:22px;margin:8px 0}p{color:#6B6280;line-height:1.5}.b{font-size:56px;font-weight:800;color:#7656C9;margin:8px 0}
.code{display:inline-block;letter-spacing:4px;font-weight:800;background:#EFE8FC;color:#5A3FA8;padding:8px 14px;border-radius:12px;margin:8px 0}
a.btn{display:block;background:#7656C9;color:#fff;text-decoration:none;font-weight:700;padding:14px;border-radius:16px;margin-top:16px}</style></head>
<body><div class="c"><div class="l">D</div><h1>${esc(o.title)}</h1>${o.big ? `<div class="b">${esc(o.big)}</div>` : ''}<p>${esc(o.desc)}</p>${o.code ? `<div class="code">${esc(o.code)}</div><p>Enter this code after you sign up.<br>সাইন আপের পর এই কোডটি দিন।</p>` : ''}
<a class="btn" href="${esc(storeUrl(o.code))}">Get DayScore · ডাউনলোড করুন</a></div></body></html>`;
}

@Controller()
export class ShareController {
  constructor(private db: Db) {}

  @Feature('growth.shareCards') @Get('share/templates') templates() { return this.db.shareCardTemplate.findMany({ where: { active: true } }); }

  /** Saves what a card shows so its link can render a preview. Only first names or aliases go in, never health or money details (21.18). */
  @Feature('growth.shareCards') @Post('share/cards') async card(@Uid() uid: string, @Body() b: { type: string; theme?: string; variant?: number; faith?: boolean; payload?: Record<string, unknown> }) {
    if (!TYPES.includes(b.type)) throw new BadRequestException('Unknown card');
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { name: true, alias: true, inviteCode: true, plan: true, shareFaith: true } });
    const theme = THEMES[b.theme ?? 'light'] ? b.theme ?? 'light' : 'light';
    if (THEMES[theme].premium && u.plan === 'FREE') throw new ForbiddenException('Premium theme');
    const variant = Math.max(0, Math.min(2, Math.round(Number(b.variant ?? 0)) || 0));
    // 21.19: faith items only when the user turned them on.
    const safe = safePayload(b.payload, !!(b.faith && u.shareFaith));
    const id = randomBytes(9).toString('base64url').slice(0, 12);
    const card = await this.db.shareCard.create({ data: { id, userId: uid, type: b.type, theme, variant, payload: { ...safe, name: u.alias || u.name.split(' ')[0], invite: u.inviteCode } } });
    await this.db.shareEvent.create({ data: { cardId: id, event: 'CREATE', channel: `${b.type}:${variant}` } });
    const base = process.env.PUBLIC_URL ?? 'https://dayscore-api.gamesyap.com';
    const url = `${base}/v1/c/${card.id}`;
    const tpl = await this.db.shareCardTemplate.findFirst({ where: { type: b.type, active: true } });
    const h = ((tpl?.headlines as L[]) ?? [])[variant] ?? ((tpl?.headlines as L[]) ?? [])[0];
    const p = card.payload as Record<string, any>;
    const fill = (s?: string) => (s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));
    // 21.10: a pre-filled caption the user can edit before sharing. 21.11: sharing gives no points or rewards.
    const caption = { en: `${fill(h?.en)} ${url}`.trim(), bn: `${bnDigits(fill(h?.bn))} ${url}`.trim() };
    return { id: card.id, url, image: `${url}/og.png`, caption, invite: u.inviteCode ? `${base}/v1/i/${u.inviteCode}` : null };
  }

  /** What the share studio needs: themes (premium ones locked on Free), the three headlines for this type, and the faith opt-in. */
  @Feature('growth.shareCards') @Get('share/options') async options(@Uid() uid: string, @Query('type') type?: string) {
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { plan: true, shareFaith: true } });
    const tpl = type ? await this.db.shareCardTemplate.findFirst({ where: { type, active: true } }) : null;
    return { themes: Object.entries(THEMES).map(([id, t]) => ({ id, ...t, locked: !!t.premium && u.plan === 'FREE' })), headlines: (tpl?.headlines as L[]) ?? [], shareFaith: u.shareFaith };
  }
  /** 21.19: faith items (prayers) appear on cards only after the user turns this on. */
  @Feature('growth.shareCards') @Put('me/share-faith') async setFaith(@Uid() uid: string, @Body() b: { on: boolean }) {
    await this.db.user.update({ where: { id: uid }, data: { shareFaith: !!b.on } });
    return { shareFaith: !!b.on };
  }

  @Feature('growth.shareCards') @Get('share/cards') mine(@Uid() uid: string) {
    return this.db.shareCard.findMany({ where: { userId: uid, deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  /** 21.21: a deleted card's link falls back to the plain app page. */
  @Feature('growth.shareCards') @Delete('share/cards/:id') async remove(@Uid() uid: string, @Param('id') id: string) {
    const c = await this.db.shareCard.findUnique({ where: { id } });
    if (!c || c.userId !== uid) throw new ForbiddenException();
    await this.db.shareCard.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  @Feature('growth.shareCards') @Post('share/events') async event(@Body() b: { cardId?: string; code?: string; channel?: string; event: string }) {
    await this.db.shareEvent.create({ data: { cardId: b.cardId ?? null, code: b.code ?? null, channel: (b.channel ?? 'OTHER').slice(0, 20), event: (b.event ?? 'SHARE').slice(0, 20) } });
    return { ok: true };
  }

  /** 21.13: an Android phone (not a link-preview bot) goes straight to the Play Store with the invite in the install referrer. */
  private toStore(req: Request, res: Response, code?: string) {
    const ua = String(req.headers['user-agent'] ?? '');
    if (/android/i.test(ua) && !BOTS.test(ua) && req.query.web === undefined) { res.redirect(302, storeUrl(code)); return true; }
    return false;
  }

  @Public() @Feature('growth.shareCards') @Get('i/:code') async invite(@Param('code') code: string, @Req() req: Request, @Res() res: Response) {
    const u = await this.db.user.findUnique({ where: { inviteCode: code.toUpperCase() }, select: { name: true, alias: true } });
    await this.db.shareEvent.create({ data: { code: code.toUpperCase(), event: 'OPEN' } });
    if (this.toStore(req, res, u ? code.toUpperCase() : undefined)) return;
    const name = u ? u.alias || u.name.split(' ')[0] : 'A friend';
    res.type('html').send(page({ title: `${name} invited you to DayScore`, desc: 'Organise your day with me. Prayer, health, study and money in one place, in Bangla. · আমার সাথে দিন গোছাও।', code: u ? code.toUpperCase() : undefined, url: `/v1/i/${code}` }));
  }

  private async view(id: string) {
    const c = await this.db.shareCard.findUnique({ where: { id } });
    if (!c || c.deletedAt) return null;
    const p = c.payload as Record<string, any>;
    const tpl = await this.db.shareCardTemplate.findFirst({ where: { type: c.type, active: true } });
    const hs = (tpl?.headlines as L[]) ?? [];
    const h = hs[c.variant] ?? hs[0] ?? { en: 'DayScore', bn: 'DayScore' };
    const fillv = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));
    const big = c.type === 'SCORE' ? p.score : c.type === 'STREAK' ? `${p.streak ?? p.days}` : c.type === 'BOARD' ? `#${p.rank}` : c.type === 'CIRCLE' ? p.circle : c.type === 'MILESTONE' ? p.milestone ?? p.title : c.type === 'BADGE' ? p.badge : c.type === 'WEEKLY' ? p.change ?? p.week : undefined;
    return { c, p, head: { en: fillv(h.en), bn: bnDigits(fillv(h.bn)) }, big: big == null ? undefined : String(big) };
  }

  @Public() @Feature('growth.shareCards') @Get('c/:id') async show(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const v = await this.view(id);
    const base = process.env.PUBLIC_URL ?? 'https://dayscore-api.gamesyap.com';
    if (!v) { if (this.toStore(req, res)) return; res.type('html').send(page({ title: 'DayScore', desc: 'Build good days with DayScore. Prayer, health, study and money in one place. · DayScore দিয়ে ভালো দিন গড়ি।', url: `/v1/c/${id}` })); return; }
    await this.db.shareEvent.create({ data: { cardId: id, event: 'OPEN', channel: `${v.c.type}:${v.c.variant}` } });
    const code = v.c.type === 'CIRCLE' ? v.p.code : v.p.invite;
    if (this.toStore(req, res, v.c.type === 'CIRCLE' ? undefined : code)) return;
    res.type('html').send(page({ title: `${v.p.name}: ${v.head.en}`, desc: `${v.head.bn} · Build good days with DayScore.`, big: v.big, code, url: `${base}/v1/c/${id}`, image: `${base}/v1/c/${id}/og.png` }));
  }

  /** 21.12: the link preview picture (1200x630) for Facebook, Messenger and WhatsApp. */
  @Public() @Feature('growth.shareCards') @Get('c/:id/og.png') async og(@Param('id') id: string, @Res() res: Response) {
    const v = await this.view(id);
    const svg = cardSvg(v ? { type: v.c.type, theme: v.c.theme, name: String(v.p.name ?? ''), head: v.head, big: v.big, code: v.c.type === 'CIRCLE' ? v.p.code : v.p.invite } : { type: 'INVITE', theme: 'light', name: '', head: { en: 'Build good days', bn: 'ভালো দিন গড়ি' } });
    const png = await sharp()(Buffer.from(svg)).png().toBuffer();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('png').send(png);
  }
}

/** The card picture drawn as SVG. Text sizes are large so it stays readable in a small preview (21.7). */
export function cardSvg(o: { type: string; theme: string; name: string; head: L; big?: string; code?: string }) {
  const t = THEMES[o.theme] ?? THEMES.light;
  const big = o.big ? `<text x="600" y="330" text-anchor="middle" font-family="Nunito, Noto Sans Bengali" font-weight="800" font-size="${o.big.length > 8 ? 80 : 150}" fill="${t.accent}">${esc(o.big)}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${t.bg}"/><circle cx="1120" cy="60" r="160" fill="${t.accent}" opacity="0.12"/><circle cx="80" cy="600" r="120" fill="${t.accent}" opacity="0.10"/>
<rect x="60" y="50" width="1080" height="530" rx="44" fill="${t.card}"/>
<text x="600" y="140" text-anchor="middle" font-family="Noto Sans Bengali, Nunito" font-weight="700" font-size="46" fill="${t.ink}">${esc(o.name ? `${o.name} · ${o.head.bn}` : o.head.bn)}</text>
<text x="600" y="196" text-anchor="middle" font-family="Nunito, Noto Sans Bengali" font-weight="600" font-size="34" fill="${t.ink}" opacity="0.75">${esc(o.head.en)}</text>
${big}
<rect x="100" y="470" width="1000" height="2" fill="${t.ink}" opacity="0.1"/>
<rect x="110" y="492" width="64" height="64" rx="18" fill="${t.accent}"/><text x="142" y="537" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="38" fill="#FFFFFF">D</text>
<text x="192" y="520" font-family="Nunito" font-weight="800" font-size="32" fill="${t.ink}">DayScore</text>
<text x="192" y="552" font-family="Noto Sans Bengali, Nunito" font-size="24" fill="${t.ink}" opacity="0.7">প্রতিদিন একটু ভালো · Get it on Google Play</text>
${o.code ? `<rect x="850" y="494" width="250" height="60" rx="16" fill="${t.accent}" opacity="0.15"/><text x="975" y="535" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="32" letter-spacing="4" fill="${t.accent}">${esc(o.code)}</text>` : ''}
</svg>`;
}

/** 21.23: share funnel per card type and headline variant (A/B). */
@FeatureExempt('admin')
@Roles(...ADMIN_ROLES)
@Controller('admin/share')
export class ShareAdminController {
  constructor(private db: Db) {}
  @Get('funnel') async funnel(@Query('days') days = '30') {
    const since = new Date(Date.now() - Math.min(365, Number(days) || 30) * 86400000);
    const cards = await this.db.shareCard.groupBy({ by: ['type', 'variant'], where: { createdAt: { gte: since } }, _count: true });
    const ev = await this.db.shareEvent.groupBy({ by: ['event', 'channel'], where: { at: { gte: since } }, _count: true });
    const rows = new Map<string, any>();
    for (const c of cards) rows.set(`${c.type}:${c.variant}`, { type: c.type, variant: c.variant, created: c._count, shared: 0, opened: 0, installed: 0, joined: 0 });
    const key = { SHARE: 'shared', OPEN: 'opened', INSTALL: 'installed', JOIN: 'joined' } as Record<string, string>;
    for (const e of ev) { const r = rows.get(e.channel); if (r && key[e.event]) r[key[e.event]] += e._count; }
    const invites = await this.db.shareEvent.count({ where: { code: { not: null }, event: 'OPEN', at: { gte: since } } });
    const installs = await this.db.shareEvent.count({ where: { event: 'INSTALL', at: { gte: since } } });
    return { since, rows: [...rows.values()].sort((a, b) => a.type.localeCompare(b.type) || a.variant - b.variant), invites: { opened: invites, installed: installs } };
  }
}
