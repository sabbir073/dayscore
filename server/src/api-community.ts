/**
 * Community (redesign Figma 49–55, Master Prompt D.9): posts seen only by the author's friends or one circle (never public),
 * likes, comments, a "popular" tab limited to the person's own friends and circles, and 1:1 chat between accepted friends.
 * Health and money data appear only through an attached score card.
 */
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { L, Uid, toDate } from './common';
import { ChatPhotos } from './api-media';
import { DayService } from './days';
import { Db } from './db';
import { Feature, Features } from './features';
import { P2 } from './p2';

const PAGE = 20;
const IMG = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX = 900_000;
const USER = { id: true, name: true, alias: true, avatarUrl: true };
type U = { id: string; name: string; alias: string | null; avatarUrl: string | null };
const person = (u?: U) => (u ? { id: u.id, name: u.alias || u.name, avatarUrl: u.avatarUrl } : { id: '', name: '—', avatarUrl: null });
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

@Controller()
export class CommunityController {
  constructor(private db: Db, private days: DayService, private p2: P2, private photos: ChatPhotos, private features: Features) {}

  private async friendIds(uid: string) {
    const rows = await this.db.friendship.findMany({ where: { userId: uid, status: 'ACCEPTED' }, select: { friendId: true } });
    return rows.map((r) => r.friendId);
  }
  private async circleIds(uid: string) {
    const rows = await this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, select: { circleId: true } });
    return rows.map((r) => r.circleId);
  }
  /** Who may see a post: the author, the author's accepted friends (FRIENDS), or members of its circle (CIRCLE). */
  private async canSee(uid: string, p: { userId: string; audience: string; circleId: string | null; status: string }) {
    if (p.status === 'REMOVED') return false;
    if (p.userId === uid) return true;
    if (p.status !== 'VISIBLE') return false;
    if (p.audience === 'CIRCLE') return !!p.circleId && (await this.circleIds(uid)).includes(p.circleId);
    return (await this.friendIds(uid)).includes(p.userId);
  }

  /** Today's score card: score, streak and up to three done tasks. */
  private async card(uid: string) {
    const today = await this.p2.today(uid);
    const [sum, stats, logs] = await Promise.all([
      this.db.daySummary.findUnique({ where: { userId_date: { userId: uid, date: toDate(today) } } }),
      this.days.stats(uid, today),
      this.db.taskLog.findMany({ where: { userId: uid, date: toDate(today), status: 'DONE' }, select: { userTaskId: true } }),
    ]);
    const tasks = logs.length ? await this.db.userTask.findMany({ where: { id: { in: logs.map((l) => l.userTaskId) } }, select: { title: true } }) : [];
    const titles = tasks.slice(0, 3).map((t) => t.title as L);
    return {
      score: sum?.score ?? 0, streak: stats.streak, done: sum?.done ?? logs.length, total: sum?.total ?? 0,
      line: { en: titles.map((t) => t.en).join(' · '), bn: titles.map((t) => t.bn).join(' · ') },
    };
  }

  private async shape(uid: string, rows: { id: string; userId: string; body: string; audience: string; circleId: string | null; card: unknown; photoMime: string | null; status: string; createdAt: Date }[]) {
    const ids = rows.map((r) => r.id);
    const [users, likes, mine, comments, circles] = await Promise.all([
      this.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: USER }),
      this.db.postLike.groupBy({ by: ['postId'], where: { postId: { in: ids } }, _count: { _all: true } }),
      this.db.postLike.findMany({ where: { postId: { in: ids }, userId: uid }, select: { postId: true } }),
      this.db.postComment.groupBy({ by: ['postId'], where: { postId: { in: ids } }, _count: { _all: true } }),
      this.db.circle.findMany({ where: { id: { in: rows.map((r) => r.circleId).filter(Boolean) as string[] } }, select: { id: true, name: true } }),
    ]);
    const u = new Map(users.map((x) => [x.id, x]));
    const lk = new Map(likes.map((x) => [x.postId, x._count._all]));
    const cm = new Map(comments.map((x) => [x.postId, x._count._all]));
    const liked = new Set(mine.map((x) => x.postId));
    const cn = new Map(circles.map((c) => [c.id, c.name]));
    return rows.map((r) => ({
      id: r.id, author: person(u.get(r.userId)), mine: r.userId === uid, body: r.body, audience: r.audience, circle: r.circleId ? { id: r.circleId, name: cn.get(r.circleId) ?? '' } : null,
      card: r.card ?? null, photo: !!r.photoMime, waiting: r.status !== 'VISIBLE', createdAt: r.createdAt,
      likes: lk.get(r.id) ?? 0, liked: liked.has(r.id), comments: cm.get(r.id) ?? 0,
    }));
  }

  /** Figma 49: FRIENDS (me and my friends), GROUPS (my circles), POPULAR (most liked in the last 30 days, inside both). Pages of 20. */
  @Feature('community.feed') @Get('feed') async feed(@Uid() uid: string, @Query('tab') tab = 'FRIENDS', @Query('page') pageQ?: string) {
    const page = Math.max(0, Number(pageQ) || 0);
    const [friends, circles] = await Promise.all([this.friendIds(uid), this.circleIds(uid)]);
    const vis = { OR: [{ status: 'VISIBLE' }, { userId: uid, status: { not: 'REMOVED' } }] };
    const friendsWhere = { audience: 'FRIENDS', userId: { in: [uid, ...friends] } };
    const circleWhere = { audience: 'CIRCLE', circleId: { in: circles } };
    if (tab === 'POPULAR') {
      if (!(await this.features.isOn(uid, 'community.popular'))) return { tab, page, items: [], more: false, off: true };
      const since = new Date(Date.now() - 30 * 86_400_000);
      const pool = await this.db.post.findMany({ where: { AND: [vis, { OR: [friendsWhere, circleWhere] }, { createdAt: { gte: since } }] }, select: { id: true }, take: 500, orderBy: { createdAt: 'desc' } });
      const counts = await this.db.postLike.groupBy({ by: ['postId'], where: { postId: { in: pool.map((p) => p.id) } }, _count: { _all: true } });
      const order = counts.sort((a, b) => b._count._all - a._count._all).slice(page * PAGE, page * PAGE + PAGE + 1).map((c) => c.postId);
      const rows = await this.db.post.findMany({ where: { id: { in: order.slice(0, PAGE) } } });
      rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      return { tab, page, items: await this.shape(uid, rows), more: order.length > PAGE };
    }
    const where = { AND: [vis, tab === 'GROUPS' ? circleWhere : friendsWhere] };
    const rows = await this.db.post.findMany({ where, orderBy: { createdAt: 'desc' }, skip: page * PAGE, take: PAGE + 1 });
    return { tab, page, items: await this.shape(uid, rows.slice(0, PAGE)), more: rows.length > PAGE };
  }

  /** Figma 50: a new post for friends or for one of my circles, with an optional score card and photo. */
  @Feature('community.feed') @Post('feed') async create(@Uid() uid: string, @Body() b: { body?: string; audience?: string; circleId?: string; card?: boolean; photo?: { mime: string; data: string } }) {
    const body = clip(b?.body, 1000);
    const audience = b?.audience === 'CIRCLE' ? 'CIRCLE' : 'FRIENDS';
    if (audience === 'CIRCLE' && !(b.circleId && (await this.circleIds(uid)).includes(b.circleId))) throw new ForbiddenException('Choose one of your circles');
    let photo: Buffer | null = null, mime: string | null = null, status = 'VISIBLE';
    if (b?.photo) {
      if (!IMG.includes(b.photo.mime)) throw new BadRequestException('Only photos can be shared');
      photo = Buffer.from(String(b.photo.data ?? ''), 'base64');
      if (!photo.length || photo.length > PHOTO_MAX) throw new BadRequestException('The photo is too big');
      mime = b.photo.mime;
      const verdict = await this.photos.check(mime, photo.toString('base64'));
      if (verdict && !verdict.safe) status = 'HIDDEN';
    }
    if (!body && !b?.card && !photo) throw new BadRequestException('Write something first');
    const since = new Date(Date.now() - 86_400_000);
    if ((await this.db.post.count({ where: { userId: uid, createdAt: { gte: since } } })) >= 20) throw new BadRequestException('That is enough posts for today');
    const p = await this.db.post.create({ data: { userId: uid, body, audience, circleId: audience === 'CIRCLE' ? b.circleId! : null, card: b?.card ? await this.card(uid) : undefined, photo: photo ? new Uint8Array(photo) : null, photoMime: mime, status } });
    return (await this.shape(uid, [p]))[0];
  }

  @Feature('community.feed') @Get('feed/card') async previewCard(@Uid() uid: string) { return this.card(uid); }

  @Feature('community.feed') @Get('feed/:id/photo') async photo(@Uid() uid: string, @Param('id') id: string, @Res() res: Response) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || !p.photo || !(await this.canSee(uid, p))) throw new NotFoundException('Not available');
    res.setHeader('Content-Type', p.photoMime ?? 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(Buffer.from(p.photo));
  }

  @Feature('community.feed') @Post('feed/:id/like') async like(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || !(await this.canSee(uid, p))) throw new NotFoundException('Post not found');
    const key = { postId_userId: { postId: id, userId: uid } };
    const had = await this.db.postLike.findUnique({ where: key });
    if (had) await this.db.postLike.delete({ where: key });
    else await this.db.postLike.create({ data: { postId: id, userId: uid } });
    return { liked: !had, likes: await this.db.postLike.count({ where: { postId: id } }) };
  }

  @Feature('community.feed') @Get('feed/:id/comments') async comments(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || !(await this.canSee(uid, p))) throw new NotFoundException('Post not found');
    const rows = await this.db.postComment.findMany({ where: { postId: id }, orderBy: { createdAt: 'asc' }, take: 200 });
    const users = new Map((await this.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: USER })).map((u) => [u.id, u]));
    return rows.map((r) => ({ id: r.id, body: r.body, createdAt: r.createdAt, author: person(users.get(r.userId)), mine: r.userId === uid }));
  }
  @Feature('community.feed') @Post('feed/:id/comments') async comment(@Uid() uid: string, @Param('id') id: string, @Body() b: { body: string }) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || !(await this.canSee(uid, p))) throw new NotFoundException('Post not found');
    const body = clip(b?.body, 500);
    if (!body) throw new BadRequestException('Write something first');
    const c = await this.db.postComment.create({ data: { postId: id, userId: uid, body } });
    if (p.userId !== uid) await this.db.notification.create({ data: { userId: p.userId, kind: 'SOCIAL', title: { en: 'New comment', bn: 'নতুন মন্তব্য' }, body: { en: body.slice(0, 80), bn: body.slice(0, 80) } } });
    return c;
  }

  @Feature('community.feed') @Delete('feed/:id') async remove(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || p.userId !== uid) throw new NotFoundException('Post not found');
    await this.db.post.update({ where: { id }, data: { status: 'REMOVED', photo: null, photoMime: null } });
    return { ok: true };
  }
  /** Anyone who can see a post may report it; three reports hide it until an admin looks. */
  @Feature('community.feed') @Post('feed/:id/report') async report(@Uid() uid: string, @Param('id') id: string) {
    const p = await this.db.post.findUnique({ where: { id } });
    if (!p || !(await this.canSee(uid, p))) throw new NotFoundException('Post not found');
    const by = [...new Set([...p.reportedBy, uid])];
    await this.db.post.update({ where: { id }, data: { reportedBy: by, status: by.length >= 3 && p.status === 'VISIBLE' ? 'HIDDEN' : p.status } });
    return { ok: true };
  }

  // ---- Figma 54–55: chat list and 1:1 conversation --------------------------------------------------------------------------

  @Feature('community.chat') @Get('chats') async chats(@Uid() uid: string) {
    const [friends, circles] = await Promise.all([this.friendIds(uid), this.db.circleMember.findMany({ where: { userId: uid, status: 'ACTIVE' }, include: { circle: true } })]);
    const users = new Map((await this.db.user.findMany({ where: { id: { in: friends } }, select: USER })).map((u) => [u.id, u]));
    const dms = await Promise.all(friends.map(async (f) => {
      const [last, unread] = await Promise.all([
        this.db.directMessage.findFirst({ where: { OR: [{ fromId: uid, toId: f }, { fromId: f, toId: uid }] }, orderBy: { createdAt: 'desc' } }),
        this.db.directMessage.count({ where: { fromId: f, toId: uid, readAt: null } }),
      ]);
      return last ? { kind: 'DM', id: f, name: person(users.get(f)).name, last: last.kind === 'CARD' ? null : last.body, card: last.kind === 'CARD', at: last.createdAt, unread } : null;
    }));
    const groups = await Promise.all(circles.map(async (m) => {
      const last = await this.db.circleMessage.findFirst({ where: { circleId: m.circleId }, orderBy: { createdAt: 'desc' } });
      if (!last) return null;
      const from = last.userId === uid ? null : person((await this.db.user.findUnique({ where: { id: last.userId }, select: USER })) ?? undefined).name;
      return { kind: 'CIRCLE', id: m.circleId, name: m.circle.name, last: from ? `${from}: ${last.body}` : last.body, at: last.createdAt, unread: 0 };
    }));
    const list = [...dms, ...groups].filter(Boolean) as { at: Date }[];
    return list.sort((a, b) => b.at.getTime() - a.at.getTime());
  }

  private async friend(uid: string, other: string) {
    if (!(await this.friendIds(uid)).includes(other)) throw new ForbiddenException('You can chat with friends only');
    const u = await this.db.user.findUnique({ where: { id: other }, select: USER });
    if (!u) throw new NotFoundException('Not found');
    return u;
  }

  @Feature('community.chat') @Get('dm/:id') async thread(@Uid() uid: string, @Param('id') other: string, @Query('before') before?: string) {
    const u = await this.friend(uid, other);
    const rows = await this.db.directMessage.findMany({
      where: { OR: [{ fromId: uid, toId: other }, { fromId: other, toId: uid }], ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      orderBy: { createdAt: 'desc' }, take: 60,
    });
    await this.db.directMessage.updateMany({ where: { fromId: other, toId: uid, readAt: null }, data: { readAt: new Date() } });
    return { with: person(u), messages: rows.reverse().map((r) => ({ id: r.id, body: r.body, kind: r.kind, card: r.card, mine: r.fromId === uid, createdAt: r.createdAt })) };
  }

  @Feature('community.chat') @Post('dm/:id') async sendDm(@Uid() uid: string, @Param('id') other: string, @Body() b: { body?: string; card?: boolean }) {
    await this.friend(uid, other);
    const body = clip(b?.body, 1000);
    if (!body && !b?.card) throw new BadRequestException('Write something first');
    const m = await this.db.directMessage.create({ data: { fromId: uid, toId: other, body, kind: b?.card ? 'CARD' : 'TEXT', card: b?.card ? await this.card(uid) : undefined } });
    return { id: m.id, body: m.body, kind: m.kind, card: m.card, mine: true, createdAt: m.createdAt };
  }
}
