import { logConsent } from './api-privacy';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, Logger, NotFoundException, OnModuleInit, Param, Post, Query, Req, Res } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import { Ai } from './ai';
import { AuthUser, Me, Public, Roles, Uid } from './common';
import { Db } from './db';
import { Feature, FeatureExempt } from './features';
import { P2 } from './p2';

/**
 * Media and AI upgrades (Phase 3 M35): activity videos, circle chat photos and food photo suggestions.
 * - Videos: admin uploads; ffmpeg makes a ≤ 2 MB silent MP4 loop (≤ 20 s) or HLS (longer). Files live in UPLOAD_DIR.
 * - Chat photos: images only, small, checked by the AI helper when it is set up, reportable, admin queue.
 * - Food photo: opt-in, never for under-18 or an eating-disorder flag; suggests 1-3 dishes, the user confirms; the photo
 *   is deleted after 24 hours.
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
const LOOP_MAX = 2 * 1024 * 1024;
const VIDEO_FILE = /^(loop\.mp4|index\.m3u8|seg\d{3}\.ts)$/;
const VTYPES: Record<string, string> = { mp4: 'video/mp4', m3u8: 'application/vnd.apple.mpegurl', ts: 'video/mp2t' };
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

function run(cmd: string, args: string[], timeoutMs = 10 * 60_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    let out = '', err = '';
    let p;
    try { p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { resolve({ code: -1, out, err: (e as Error).message }); return; }
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code: code ?? -1, out, err }); });
  });
}

@Injectable()
export class Videos implements OnModuleInit {
  private log = new Logger('Videos');
  private queue: Promise<void> = Promise.resolve();
  constructor(private db: Db) {}
  onModuleInit() { try { mkdirSync(join(UPLOAD_DIR, 'videos'), { recursive: true }); } catch { /* read-only disk: uploads will fail with a message */ } }

  dir(id: string) { return join(UPLOAD_DIR, 'videos', id); }

  /** Public URL path (under /v1) of a ready video, or the external URL. */
  urlOf(v: { id: string; kind: string; url: string | null }) {
    if (v.kind === 'URL') return v.url;
    return `/media/v/${v.id}/${v.kind === 'HLS' ? 'index.m3u8' : 'loop.mp4'}`;
  }

  /** Ready videos by activity slug, for the player and the library. */
  async bySlug(slugs: string[]) {
    if (!slugs.length) return new Map<string, { url: string; kind: string; durationSec: number | null }>();
    const rows = await this.db.mediaVideo.findMany({ where: { itemSlug: { in: slugs }, status: 'READY' }, orderBy: { updatedAt: 'desc' } });
    const m = new Map<string, { url: string; kind: string; durationSec: number | null }>();
    for (const r of rows) if (r.itemSlug && !m.has(r.itemSlug)) m.set(r.itemSlug, { url: this.urlOf(r) ?? '', kind: r.kind, durationSec: r.durationSec });
    return m;
  }

  enqueue(id: string, input: string) {
    this.queue = this.queue.then(() => this.process(id, input)).catch((e) => this.log.warn(`video ${id}: ${(e as Error).message}`));
  }

  private async probe(input: string) {
    const r = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', input], 60_000);
    if (r.code !== 0) return null;
    try {
      const j = JSON.parse(r.out);
      return { duration: Number(j.format?.duration) || 0, width: j.streams?.[0]?.width ?? null, height: j.streams?.[0]?.height ?? null };
    } catch { return null; }
  }

  async process(id: string, input: string) {
    const dir = this.dir(id);
    const fail = async (error: string) => { await this.db.mediaVideo.update({ where: { id }, data: { status: 'FAILED', error } }); rmSync(input, { force: true }); };
    const info = await this.probe(input);
    if (!info) return fail('This file could not be read as a video (or ffmpeg is not installed on the server).');
    let kind = 'LOOP';
    if (info.duration <= 20.5) {
      const out = join(dir, 'loop.mp4');
      let ok = false;
      for (const [crf, h] of [[28, 720], [33, 540], [38, 360]] as const) {
        const r = await run('ffmpeg', ['-y', '-i', input, '-an', '-t', '20', '-vf', `scale=-2:'min(${h},ih)',fps=30`, '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', String(crf), '-movflags', '+faststart', out]);
        if (r.code !== 0) return fail(`ffmpeg failed: ${r.err.slice(-300)}`);
        if (statSync(out).size <= LOOP_MAX) { ok = true; break; }
      }
      if (!ok) return fail('Could not get this loop under 2 MB. Trim it or use a simpler background.');
    } else {
      kind = 'HLS';
      const r = await run('ffmpeg', ['-y', '-i', input, '-vf', "scale=-2:'min(540,ih)'", '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '27',
        '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-hls_time', '6', '-hls_playlist_type', 'vod', '-hls_segment_filename', join(dir, 'seg%03d.ts'), join(dir, 'index.m3u8')], 30 * 60_000);
      if (r.code !== 0) return fail(`ffmpeg failed: ${r.err.slice(-300)}`);
    }
    rmSync(input, { force: true });
    let bytes = 0;
    for (const f of readdirSync(dir)) bytes += statSync(join(dir, f)).size;
    const v = await this.db.mediaVideo.update({ where: { id }, data: { status: 'READY', kind, bytes, durationSec: Math.round(info.duration * 10) / 10, width: info.width, height: info.height, error: null } });
    await this.activate(v);
  }

  /** The newest ready video wins: older ones for the same activity are removed. */
  async activate(v: { id: string; itemSlug: string | null }) {
    if (!v.itemSlug) return;
    await this.db.activityItem.updateMany({ where: { slug: v.itemSlug }, data: { mediaKey: v.id } });
    const old = await this.db.mediaVideo.findMany({ where: { itemSlug: v.itemSlug, id: { not: v.id } } });
    for (const o of old) { rmSync(this.dir(o.id), { recursive: true, force: true }); await this.db.mediaVideo.delete({ where: { id: o.id } }); }
  }
}

@FeatureExempt('public media')
@Controller('media/v')
export class VideoFilesController {
  @Public() @Get(':id/:file') file(@Param('id') id: string, @Param('file') file: string, @Res() res: Response) {
    if (!/^[a-z0-9]{10,40}$/.test(id) || !VIDEO_FILE.test(file)) throw new NotFoundException('No such video');
    const path = join(UPLOAD_DIR, 'videos', id, file);
    if (!existsSync(path)) throw new NotFoundException('No such video');
    res.setHeader('Content-Type', VTYPES[file.split('.').pop()!]);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(path);
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN')
@Controller('admin/videos')
export class VideosAdminController {
  constructor(private db: Db, private videos: Videos) {}

  @Get() async list() {
    const [rows, items] = await Promise.all([
      this.db.mediaVideo.findMany({ orderBy: { updatedAt: 'desc' } }),
      this.db.activityItem.findMany({ where: { status: 'PUBLISHED' }, select: { slug: true, name: true, kind: true, mediaKey: true }, orderBy: [{ kind: 'asc' }, { slug: 'asc' }] }),
    ]);
    return { videos: rows.map((r) => ({ ...r, src: this.videos.urlOf(r) })), items, withVideo: items.filter((i) => i.mediaKey).length };
  }

  /** Raw video body (Content-Type video/*), up to 80 MB. Processing runs in the background; poll the list. */
  @Post(':slug') async upload(@Me() me: AuthUser, @Param('slug') slug: string, @Req() req: Request) {
    if (!(await this.db.activityItem.findUnique({ where: { slug } }))) throw new NotFoundException('Activity not found');
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException('Send the video file as the request body (Content-Type video/mp4 or similar)');
    const v = await this.db.mediaVideo.create({ data: { itemSlug: slug, createdById: me.id } });
    const dir = this.videos.dir(v.id);
    mkdirSync(dir, { recursive: true });
    const input = join(UPLOAD_DIR, 'videos', `${v.id}.upload`);
    writeFileSync(input, body);
    this.videos.enqueue(v.id, input);
    return { id: v.id, status: 'PROCESSING' };
  }

  /** A longer video hosted elsewhere (HLS .m3u8 or MP4 over https). */
  @Post(':slug/url') async link(@Me() me: AuthUser, @Param('slug') slug: string, @Body() b: { url: string }) {
    if (!(await this.db.activityItem.findUnique({ where: { slug } }))) throw new NotFoundException('Activity not found');
    const url = clip(b?.url, 500);
    if (!/^https:\/\/[^\s]+\.(m3u8|mp4)(\?[^\s]*)?$/i.test(url)) throw new BadRequestException('Use an https link to an .m3u8 or .mp4 file');
    const v = await this.db.mediaVideo.create({ data: { itemSlug: slug, kind: 'URL', url, status: 'READY', createdById: me.id } });
    await this.videos.activate(v);
    return v;
  }

  @Delete(':id') async remove(@Param('id') id: string) {
    const v = await this.db.mediaVideo.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Not found');
    rmSync(this.videos.dir(id), { recursive: true, force: true });
    await this.db.mediaVideo.delete({ where: { id } });
    if (v.itemSlug) await this.db.activityItem.updateMany({ where: { slug: v.itemSlug, mediaKey: id }, data: { mediaKey: null } });
    return { ok: true };
  }
}

// ---- Circle chat photos --------------------------------------------------------------------------------------------------

const PHOTO_MAX = 700_000;

@Injectable()
export class ChatPhotos {
  constructor(private db: Db, private ai: Ai) {}

  /** Teen-only circle: every active member is under 18 (health profile) or a linked teen. */
  async teenOnly(circleId: string) {
    const ids = (await this.db.circleMember.findMany({ where: { circleId, status: 'ACTIVE' }, select: { userId: true } })).map((m) => m.userId);
    if (!ids.length) return false;
    const [hp, teens] = await Promise.all([
      this.db.healthProfile.findMany({ where: { userId: { in: ids }, ageBand: 'UNDER_18' }, select: { userId: true } }),
      this.db.parentLink.findMany({ where: { teenUserId: { in: ids }, status: 'ACTIVE' }, select: { teenUserId: true } }),
    ]);
    const young = new Set([...hp.map((x) => x.userId), ...teens.map((x) => x.teenUserId!)]);
    return ids.every((i) => young.has(i));
  }
  async allowed(c: { id: string; photos: string }) {
    if (c.photos === 'ON') return true;
    if (c.photos === 'OFF') return false;
    return !(await this.teenOnly(c.id));
  }

  /** The AI helper's view: null when no helper is set up (the photo is then shown and stays reportable). */
  async check(mime: string, base64: string) {
    if (!(await this.ai.ready())) return null;
    const r = await this.ai.ask<{ safe: boolean; reason: string }>({
      system: 'You moderate photos for a family-friendly group chat in a wellness app. Mark unsafe: nudity or sexual content, graphic violence or gore, self-harm, weapons aimed at people, hate symbols, drugs. Everyday photos (food, people fully clothed, places, documents, screenshots) are safe.',
      text: 'Is this photo safe for the chat? Give a short reason.',
      images: [{ mime, base64 }],
      schema: { type: 'object', properties: { safe: { type: 'boolean' }, reason: { type: 'string' } }, required: ['safe', 'reason'], additionalProperties: false },
      maxTokens: 400,
    });
    return r;
  }
}

@Controller('circles')
export class ChatPhotoController {
  constructor(private db: Db, private photos: ChatPhotos) {}

  private async member(uid: string, id: string) {
    const m = await this.db.circleMember.findFirst({ where: { circleId: id, userId: uid, status: 'ACTIVE' }, include: { circle: true } });
    if (!m) throw new NotFoundException('Circle not found');
    return m;
  }

  @Feature('social.circles.chatPhotos') @Get(':id/photo-settings') async settings(@Uid() uid: string, @Param('id') id: string) {
    const m = await this.member(uid, id);
    return { photos: m.circle.photos, allowed: await this.photos.allowed(m.circle), teenOnly: await this.photos.teenOnly(id), canEdit: ['LEADER', 'CO_LEADER'].includes(m.role) };
  }
  @Feature('social.circles.chatPhotos') @Post(':id/photo-settings') async setPhotos(@Uid() uid: string, @Param('id') id: string, @Body() b: { photos: string }) {
    const m = await this.member(uid, id);
    if (!['LEADER', 'CO_LEADER'].includes(m.role)) throw new ForbiddenException('Only the leader can do this');
    if (!['AUTO', 'ON', 'OFF'].includes(b?.photos)) throw new BadRequestException('AUTO, ON or OFF');
    await this.db.circle.update({ where: { id }, data: { photos: b.photos } });
    return this.settings(uid, id);
  }

  @Feature('social.circles.chatPhotos') @Post(':id/photos') async send(@Uid() uid: string, @Param('id') id: string, @Body() b: { mime: string; data: string; caption?: string }) {
    const m = await this.member(uid, id);
    if (!(await this.photos.allowed(m.circle))) throw new ForbiddenException('Photos are off in this circle');
    if (!IMG.includes(b?.mime)) throw new BadRequestException('Only photos can be shared');
    const bytes = Buffer.from(String(b.data ?? ''), 'base64');
    if (!bytes.length || bytes.length > PHOTO_MAX) throw new BadRequestException('The photo is too big');
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    if ((await this.db.chatPhoto.count({ where: { userId: uid, createdAt: { gte: today } } })) >= 30) throw new BadRequestException('That is enough photos for today');
    const verdict = await this.photos.check(b.mime, bytes.toString('base64'));
    const flagged = verdict ? !verdict.safe : false;
    const p = await this.db.chatPhoto.create({ data: { circleId: id, userId: uid, mime: b.mime, bytes, status: flagged ? 'HIDDEN' : 'VISIBLE', check: verdict ? (flagged ? 'AI_FLAGGED' : 'AI_OK') : 'UNCHECKED' } });
    const msg = await this.db.circleMessage.create({ data: { circleId: id, userId: uid, body: clip(b.caption, 300), kind: 'PHOTO', refId: p.id } });
    await this.db.chatPhoto.update({ where: { id: p.id }, data: { messageId: msg.id } });
    return { ...msg, photo: { id: p.id, status: p.status } };
  }

  /** Bytes for members: visible photos, or your own while it waits for a check. */
  @Feature('social.circles.chatPhotos') @Get(':id/photos/:pid') async image(@Uid() uid: string, @Param('id') id: string, @Param('pid') pid: string, @Res() res: Response) {
    await this.member(uid, id);
    const p = await this.db.chatPhoto.findFirst({ where: { id: pid, circleId: id } });
    if (!p || p.status === 'REMOVED' || (p.status !== 'VISIBLE' && p.userId !== uid)) throw new NotFoundException('Not available');
    res.setHeader('Content-Type', p.mime);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(Buffer.from(p.bytes));
  }

  /** Any member can report: the photo is hidden at once and goes to the admin queue. */
  @Feature('social.circles.chatPhotos') @Post(':id/photos/:pid/report') async report(@Uid() uid: string, @Param('id') id: string, @Param('pid') pid: string) {
    await this.member(uid, id);
    const p = await this.db.chatPhoto.findFirst({ where: { id: pid, circleId: id } });
    if (!p) throw new NotFoundException('Not found');
    if (p.userId === uid) { await this.db.chatPhoto.update({ where: { id: pid }, data: { status: 'REMOVED', bytes: Buffer.alloc(0) } }); return { ok: true, removed: true }; }
    await this.db.chatPhoto.update({ where: { id: pid }, data: { status: p.status === 'REMOVED' ? 'REMOVED' : 'HIDDEN', reportedBy: [...new Set([...p.reportedBy, uid])] } });
    return { ok: true };
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'PRODUCT_ADMIN')
@Controller('admin/chat-photos')
export class ChatPhotosAdminController {
  constructor(private db: Db) {}
  @Get() async queue(@Query('status') status?: string) {
    const where = status === 'UNCHECKED' ? { status: 'VISIBLE', check: 'UNCHECKED', reviewedAt: null } : status === 'ALL' ? { status: { not: 'REMOVED' } } : { status: 'HIDDEN' };
    const rows = await this.db.chatPhoto.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, circleId: true, userId: true, status: true, check: true, reportedBy: true, createdAt: true, reviewedAt: true } });
    const [users, circles] = await Promise.all([
      this.db.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, name: true, email: true } }),
      this.db.circle.findMany({ where: { id: { in: rows.map((r) => r.circleId) } }, select: { id: true, name: true } }),
    ]);
    const counts = { hidden: await this.db.chatPhoto.count({ where: { status: 'HIDDEN' } }), unchecked: await this.db.chatPhoto.count({ where: { status: 'VISIBLE', check: 'UNCHECKED', reviewedAt: null } }) };
    return { counts, rows: rows.map((r) => ({ ...r, reports: r.reportedBy.length, reportedBy: undefined, user: users.find((u) => u.id === r.userId), circle: circles.find((c) => c.id === r.circleId)?.name })) };
  }
  @Get(':id/image') async image(@Param('id') id: string, @Res() res: Response) {
    const p = await this.db.chatPhoto.findUnique({ where: { id } });
    if (!p || p.status === 'REMOVED') throw new NotFoundException('Not found');
    res.setHeader('Content-Type', p.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(Buffer.from(p.bytes));
  }
  @Post(':id') async decide(@Me() me: AuthUser, @Param('id') id: string, @Body() b: { action: 'keep' | 'remove' }) {
    const p = await this.db.chatPhoto.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Not found');
    const keep = b?.action === 'keep';
    await this.db.chatPhoto.update({ where: { id }, data: keep ? { status: 'VISIBLE', reviewedBy: me.id, reviewedAt: new Date() } : { status: 'REMOVED', bytes: Buffer.alloc(0), reviewedBy: me.id, reviewedAt: new Date() } });
    if (!keep) await this.db.notification.create({ data: { userId: p.userId, kind: 'SOCIAL', title: { en: 'A photo you shared was removed', bn: 'আপনার শেয়ার করা একটি ছবি সরানো হয়েছে' }, body: { en: 'It did not fit the circle rules.', bn: 'এটি সার্কেলের নিয়মের সাথে মেলেনি।' } } }).catch(() => undefined);
    return { ok: true };
  }
}

// ---- Food photo ----------------------------------------------------------------------------------------------------------

type Cand = { id: string; kind: 'dish' | 'food'; en: string; bn: string; grams: number; kcal100: number };

@Controller('food/photo')
export class FoodPhotoController {
  private cands: { at: number; rows: Cand[] } | null = null;
  constructor(private db: Db, private ai: Ai, private p2: P2) {}

  /** Dishes and common foods the model may pick from (it never invents a food that is not in the engine). */
  private async candidates() {
    if (this.cands && Date.now() - this.cands.at < 3600_000) return this.cands.rows;
    const [dishes, foods] = await Promise.all([
      this.db.dish.findMany({ where: { status: 'PUBLISHED' } }),
      this.db.foodItem.findMany({ where: { status: 'PUBLISHED' }, orderBy: { id: 'asc' } }),
    ]);
    const rows: Cand[] = [
      ...dishes.map((d: any) => ({ id: d.id, kind: 'dish' as const, en: d.name?.en ?? d.id, bn: d.name?.bn ?? '', grams: d.servingG || 250, kcal100: Number(d.per100g?.kcal ?? 0) })),
      ...foods.map((f: any) => ({ id: f.id, kind: 'food' as const, en: f.name?.en ?? f.id, bn: f.name?.bn ?? '', grams: Number(f.portions?.[1]?.grams ?? f.portions?.[0]?.grams ?? 100) || 100, kcal100: Number(f.per100g?.kcal ?? 0) })),
    ];
    this.cands = { at: Date.now(), rows };
    return rows;
  }

  @Feature('food.photo') @Post() async suggest(@Uid() uid: string, @Body() b: { mime: string; data: string; consent?: boolean }) {
    if (!b?.consent) throw new BadRequestException('Please agree first: the photo is sent to the AI helper and deleted after 24 hours');
    const last = await this.db.consentLog.findFirst({ where: { userId: uid, kind: 'FOOD_PHOTO' }, orderBy: { createdAt: 'desc' } });
    if (!last?.granted) await logConsent(this.db, uid, 'FOOD_PHOTO', true);
    const { hp } = await this.p2.conditions(uid);
    if (hp?.ageBand === 'UNDER_18' || hp?.edFlag) throw new ForbiddenException('Food photo is not available for your profile');
    if (!IMG.includes(b.mime)) throw new BadRequestException('Only photos');
    const bytes = Buffer.from(String(b.data ?? ''), 'base64');
    if (!bytes.length || bytes.length > PHOTO_MAX) throw new BadRequestException('The photo is too big');
    await this.db.privateBlob.create({ data: { ownerKey: `food:${uid}`, kind: 'FOOD', mime: b.mime, bytes, expiresAt: new Date(Date.now() + 86_400_000) } });
    await this.db.privateBlob.deleteMany({ where: { kind: 'FOOD', expiresAt: { lt: new Date() } } });
    const cands = await this.candidates();
    const list = cands.map((c) => `${c.id} | ${c.en}${c.bn ? ` / ${c.bn}` : ''}`).join('\n');
    const r = await this.ai.ask<{ items: { id: string; grams: number }[] }>({
      system: 'You look at a photo of a meal in Bangladesh and pick what is on the plate from a fixed list. Only use ids from the list. '
        + 'Pick 1 to 3 items, most visible first, with an estimated portion in grams. If it is not food, return an empty list. Never comment on the person or their body.'
        + `\n\nThe list (id | name):\n${list}`,
      cacheSystem: true,
      text: 'What is on this plate?',
      images: [{ mime: b.mime, base64: bytes.toString('base64') }],
      schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, grams: { type: 'number' } }, required: ['id', 'grams'], additionalProperties: false } } }, required: ['items'], additionalProperties: false },
      maxTokens: 800,
    });
    if (!r) throw new BadRequestException('The photo could not be read just now. Add the food by name instead.');
    const byId = new Map(cands.map((c) => [c.id, c]));
    const items = (r.items ?? []).filter((x) => byId.has(x.id)).slice(0, 3).map((x) => {
      const c = byId.get(x.id)!;
      const g = Math.min(1500, Math.max(10, Math.round(Number(x.grams) || c.grams)));
      const chips = [...new Set([Math.round(g * 0.5), g, Math.round(g * 1.5)])];
      return { id: c.id, kind: c.kind, name: { en: c.en, bn: c.bn || c.en }, grams: g, chips, kcal: c.kcal100 ? Math.round((c.kcal100 * g) / 100) : null };
    });
    return { items, note: { en: 'Check and confirm. The photo is deleted after 24 hours.', bn: 'দেখে নিশ্চিত করুন। ছবিটি ২৪ ঘণ্টা পর মুছে যাবে।' } };
  }
}

// ---- Dish photos (admin adds a picture per dish; the diet chart shows it instead of the food group icon) -----------------

const DISH_FILE = /^[a-z0-9_-]{1,60}\.webp$/;
const dishDir = () => join(UPLOAD_DIR, 'dishes');

@FeatureExempt('public media')
@Controller('media/d')
export class DishFilesController {
  @Public() @Get(':file') file(@Param('file') file: string, @Res() res: Response) {
    const path = join(dishDir(), file);
    if (!DISH_FILE.test(file) || !existsSync(path)) throw new NotFoundException('No such photo');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(path);
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN')
@Controller('admin/dish-photos')
export class DishPhotosAdminController {
  constructor(private db: Db) {}

  @Get() async list() {
    const rows = await this.db.dish.findMany({ select: { id: true, name: true, imageKey: true, status: true }, orderBy: { id: 'asc' } });
    return { dishes: rows.map((d) => ({ ...d, src: d.imageKey ? `/media/${d.imageKey}` : null })), withPhoto: rows.filter((d) => d.imageKey).length };
  }

  /** Raw image body (Content-Type image/jpeg, png or webp), up to 12 MB. Saved as a 640 px square WebP, usually under 60 KB. */
  @Post(':id') async upload(@Me() me: AuthUser, @Param('id') id: string, @Req() req: Request) {
    if (!DISH_FILE.test(`${id}.webp`)) throw new BadRequestException('This dish id cannot hold a photo');
    const dish = await this.db.dish.findUnique({ where: { id } });
    if (!dish) throw new NotFoundException('Dish not found');
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException('Send the picture as the request body (JPEG, PNG or WebP)');
    let out: Buffer;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      out = await require('sharp')(body, { failOn: 'error' }).rotate().resize(640, 640, { fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toBuffer();
    } catch { throw new BadRequestException('This file is not a picture we can read. Use JPEG, PNG or WebP.'); }
    mkdirSync(dishDir(), { recursive: true });
    writeFileSync(join(dishDir(), `${id}.webp`), out);
    // The version makes phones fetch the new picture although the file name stays the same.
    const imageKey = `d/${id}.webp?v=${Date.now().toString(36)}`;
    await this.db.dish.update({ where: { id }, data: { imageKey } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'dish.photo', entity: 'Dish', entityId: id, after: { imageKey, bytes: out.length } } }).catch(() => undefined);
    return { id, imageKey, src: `/media/${imageKey}`, bytes: out.length };
  }

  @Delete(':id') async remove(@Me() me: AuthUser, @Param('id') id: string) {
    const dish = await this.db.dish.findUnique({ where: { id } });
    if (!dish) throw new NotFoundException('Dish not found');
    await this.db.dish.update({ where: { id }, data: { imageKey: null } });
    if (DISH_FILE.test(`${id}.webp`)) rmSync(join(dishDir(), `${id}.webp`), { force: true });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'dish.photo.remove', entity: 'Dish', entityId: id } }).catch(() => undefined);
    return { id, imageKey: null };
  }
}

// ---- Weekly baby pictures (admin adds one picture per pregnancy week; the app shows it beside the size comparison) --------

const WEEK_FILE = /^(?:[1-9]|[1-3][0-9]|4[0-2])\.webp$/;
const weekDir = () => join(UPLOAD_DIR, 'weeks');

@FeatureExempt('public media')
@Controller('media/w')
export class WeekFilesController {
  @Public() @Get(':file') file(@Param('file') file: string, @Res() res: Response) {
    const path = join(weekDir(), file);
    if (!WEEK_FILE.test(file) || !existsSync(path)) throw new NotFoundException('No such picture');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(path);
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN')
@Controller('admin/week-pictures')
export class WeekPicturesAdminController {
  constructor(private db: Db) {}

  @Get() async list() {
    const rows = await this.db.pregnancyWeek.findMany({ select: { week: true, size: true, imageKey: true, status: true }, orderBy: { week: 'asc' } });
    return { weeks: rows.map((w) => ({ ...w, src: w.imageKey ? `/media/${w.imageKey}` : null })), withPicture: rows.filter((w) => w.imageKey).length };
  }

  /** Raw image body (JPEG, PNG or WebP), up to 12 MB. Saved as a 640 px square WebP. */
  @Post(':week') async upload(@Me() me: AuthUser, @Param('week') week: string, @Req() req: Request) {
    if (!WEEK_FILE.test(`${week}.webp`)) throw new BadRequestException('Pick a week from 1 to 42');
    const row = await this.db.pregnancyWeek.findUnique({ where: { week: +week } });
    if (!row) throw new NotFoundException('This week has no note yet');
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException('Send the picture as the request body (JPEG, PNG or WebP)');
    let out: Buffer;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      out = await require('sharp')(body, { failOn: 'error' }).rotate().resize(640, 640, { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toBuffer();
    } catch { throw new BadRequestException('This file is not a picture we can read. Use JPEG, PNG or WebP.'); }
    mkdirSync(weekDir(), { recursive: true });
    writeFileSync(join(weekDir(), `${+week}.webp`), out);
    const imageKey = `w/${+week}.webp?v=${Date.now().toString(36)}`;
    await this.db.pregnancyWeek.update({ where: { week: +week }, data: { imageKey } });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'week.picture', entity: 'PregnancyWeek', entityId: String(+week), after: { imageKey, bytes: out.length } } }).catch(() => undefined);
    return { week: +week, imageKey, src: `/media/${imageKey}`, bytes: out.length };
  }

  @Delete(':week') async remove(@Me() me: AuthUser, @Param('week') week: string) {
    if (!WEEK_FILE.test(`${week}.webp`)) throw new BadRequestException('Pick a week from 1 to 42');
    await this.db.pregnancyWeek.updateMany({ where: { week: +week }, data: { imageKey: null } });
    rmSync(join(weekDir(), `${+week}.webp`), { force: true });
    await this.db.auditLog.create({ data: { actorId: me.id, action: 'week.picture.remove', entity: 'PregnancyWeek', entityId: String(+week) } }).catch(() => undefined);
    return { ok: true };
  }
}

// ---- Profile pictures (owner 2026-12-16: people add their own photo) ------------------------------------------------------

const AVATAR_FILE = /^[a-z0-9]{8,40}-[a-z0-9]{4,12}\.webp$/;
const avatarDir = () => join(UPLOAD_DIR, 'avatars');

@FeatureExempt('public media')
@Controller('media/a')
export class AvatarFilesController {
  @Public() @Get(':file') file(@Param('file') file: string, @Res() res: Response) {
    const path = join(avatarDir(), file);
    if (!AVATAR_FILE.test(file) || !existsSync(path)) throw new NotFoundException('No such picture');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(path);
  }
}

@FeatureExempt('own profile')
@Controller('me/avatar')
export class AvatarController {
  constructor(private db: Db) {}

  /** Raw image body (JPEG, PNG or WebP, up to 12 MB). Saved as a 320 px square WebP; the old picture is removed. */
  @Post() async upload(@Uid() uid: string, @Req() req: Request) {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException('Send the picture as the request body (JPEG, PNG or WebP)');
    let out: Buffer;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      out = await require('sharp')(body, { failOn: 'error' }).rotate().resize(320, 320, { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toBuffer();
    } catch { throw new BadRequestException('This file is not a picture we can read. Use JPEG, PNG or WebP.'); }
    const file = `${uid.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36)}.webp`;
    if (!AVATAR_FILE.test(file)) throw new BadRequestException('Cannot save this picture');
    mkdirSync(avatarDir(), { recursive: true });
    writeFileSync(join(avatarDir(), file), out);
    await this.dropOld(uid);
    const avatarUrl = `/media/a/${file}`;
    await this.db.user.update({ where: { id: uid }, data: { avatarUrl } });
    return { avatarUrl, bytes: out.length };
  }

  @Delete() async remove(@Uid() uid: string) {
    await this.dropOld(uid);
    await this.db.user.update({ where: { id: uid }, data: { avatarUrl: null } });
    return { avatarUrl: null };
  }

  private async dropOld(uid: string) {
    const u = await this.db.user.findUnique({ where: { id: uid }, select: { avatarUrl: true } });
    const old = u?.avatarUrl?.startsWith('/media/a/') ? u.avatarUrl.slice('/media/a/'.length) : null;
    if (old && AVATAR_FILE.test(old)) rmSync(join(avatarDir(), old), { force: true });
  }
}
