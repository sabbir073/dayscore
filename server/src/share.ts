import { BadRequestException, Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { L, Public, Uid } from './common';
import { Feature } from './features';
import { Db } from './db';

const TYPES = ['INVITE', 'CIRCLE', 'SCORE', 'STREAK', 'WEEKLY', 'BOARD', 'BADGE', 'MILESTONE'];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const STORE = process.env.PLAY_STORE_URL ?? 'https://play.google.com/store/apps/details?id=app.dayscore';

/** A small, fast landing page with Open Graph tags so links look good in Messenger, WhatsApp and Facebook. */
function page(o: { title: string; desc: string; big?: string; code?: string; url: string }) {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title><meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.desc)}"><meta property="og:url" content="${esc(o.url)}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary">
<style>body{margin:0;font-family:system-ui,'Hind Siliguri',sans-serif;background:#F6F2FD;color:#2B2340;display:grid;place-items:center;min-height:100vh}
.c{background:#fff;border-radius:28px;padding:32px 28px;max-width:360px;width:calc(100% - 48px);text-align:center;box-shadow:0 10px 40px #7656c933}
.l{width:56px;height:56px;border-radius:18px;background:#7656C9;color:#fff;font-weight:800;font-size:26px;display:grid;place-items:center;margin:0 auto 12px}
h1{font-size:22px;margin:8px 0}p{color:#6B6280;line-height:1.5}.b{font-size:56px;font-weight:800;color:#7656C9;margin:8px 0}
.code{display:inline-block;letter-spacing:4px;font-weight:800;background:#EFE8FC;color:#5A3FA8;padding:8px 14px;border-radius:12px;margin:8px 0}
a.btn{display:block;background:#7656C9;color:#fff;text-decoration:none;font-weight:700;padding:14px;border-radius:16px;margin-top:16px}</style></head>
<body><div class="c"><div class="l">D</div><h1>${esc(o.title)}</h1>${o.big ? `<div class="b">${esc(o.big)}</div>` : ''}<p>${esc(o.desc)}</p>${o.code ? `<div class="code">${esc(o.code)}</div><p>Enter this code after you sign up.<br>সাইন আপের পর এই কোডটি দিন।</p>` : ''}
<a class="btn" href="${esc(STORE)}${o.code ? `&referrer=${encodeURIComponent('code=' + o.code)}` : ''}">Get DayScore · ডাউনলোড করুন</a></div></body></html>`;
}

@Controller()
export class ShareController {
  constructor(private db: Db) {}

  @Feature('growth.shareCards') @Get('share/templates') templates() { return this.db.shareCardTemplate.findMany({ where: { active: true } }); }

  /** Saves what a card shows so its link can render a preview. Only first names or aliases go in, never health or money details. */
  @Feature('growth.shareCards') @Post('share/cards') async card(@Uid() uid: string, @Body() b: { type: string; theme?: string; payload?: Record<string, unknown> }) {
    if (!TYPES.includes(b.type)) throw new BadRequestException('Unknown card');
    const u = await this.db.user.findUniqueOrThrow({ where: { id: uid }, select: { name: true, alias: true, inviteCode: true } });
    const safe = Object.fromEntries(Object.entries(b.payload ?? {}).filter(([k]) => ['score', 'streak', 'days', 'rank', 'change', 'title', 'circle', 'code', 'badge'].includes(k)).map(([k, v]) => [k, typeof v === 'object' ? v : String(v).slice(0, 60)]));
    const id = randomBytes(9).toString('base64url').slice(0, 12);
    const card = await this.db.shareCard.create({ data: { id, userId: uid, type: b.type, theme: b.theme ?? 'light', payload: { ...safe, name: u.alias || u.name.split(' ')[0], invite: u.inviteCode } } });
    const base = process.env.PUBLIC_URL ?? 'https://dayscore-api.gamesyap.com';
    return { id: card.id, url: `${base}/v1/c/${card.id}`, invite: u.inviteCode ? `${base}/v1/i/${u.inviteCode}` : null };
  }

  @Feature('growth.shareCards') @Post('share/events') async event(@Body() b: { cardId?: string; code?: string; channel?: string; event: string }) {
    await this.db.shareEvent.create({ data: { cardId: b.cardId ?? null, code: b.code ?? null, channel: (b.channel ?? 'OTHER').slice(0, 20), event: (b.event ?? 'SHARE').slice(0, 20) } });
    return { ok: true };
  }

  @Public() @Feature('growth.shareCards') @Get('i/:code') async invite(@Param('code') code: string, @Res() res: Response) {
    const u = await this.db.user.findUnique({ where: { inviteCode: code.toUpperCase() }, select: { name: true, alias: true } });
    await this.db.shareEvent.create({ data: { code: code.toUpperCase(), event: 'OPEN' } });
    const name = u ? u.alias || u.name.split(' ')[0] : 'A friend';
    res.type('html').send(page({ title: `${name} invited you to DayScore`, desc: 'Organise your day with me. Prayer, health, study and money in one place, in Bangla. · আমার সাথে দিন গোছাও।', code: u ? code.toUpperCase() : undefined, url: `/v1/i/${code}` }));
  }

  @Public() @Feature('growth.shareCards') @Get('c/:id') async show(@Param('id') id: string, @Res() res: Response) {
    const c = await this.db.shareCard.findUnique({ where: { id } });
    if (!c || c.deletedAt) { res.status(404).type('html').send(page({ title: 'DayScore', desc: 'This card is no longer available.', url: `/v1/c/${id}` })); return; }
    await this.db.shareEvent.create({ data: { cardId: id, event: 'OPEN' } });
    const p = c.payload as Record<string, any>;
    const tpl = await this.db.shareCardTemplate.findFirst({ where: { type: c.type, active: true } });
    const head = ((tpl?.headlines as L[]) ?? [])[0]?.en ?? 'DayScore';
    const fillv = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));
    const big = c.type === 'SCORE' ? p.score : c.type === 'STREAK' ? `${p.streak ?? p.days} days` : c.type === 'BOARD' ? `#${p.rank}` : c.type === 'CIRCLE' ? p.circle : undefined;
    res.type('html').send(page({ title: `${p.name}: ${fillv(head)}`, desc: 'Build good days with DayScore. · DayScore দিয়ে ভালো দিন গড়ি।', big, code: c.type === 'CIRCLE' ? p.code : p.invite, url: `/v1/c/${id}` }));
  }
}
