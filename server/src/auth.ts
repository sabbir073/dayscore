import { logConsent } from './api-privacy';
import { BadRequestException, Body, Controller, Delete, Get, Injectable, Param, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { AuthUser, Me, Public, need } from './common';
import { Feature } from './features';
import { Db } from './db';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class AuthService {
  constructor(private db: Db, private jwt: JwtService) {}

  publicUser(u: { id: string; email: string; name: string; nickname: string | null; avatarUrl: string | null; role: string; plan: string; premiumUntil: Date | null; locale: string }) {
    return { id: u.id, email: u.email, name: u.name, nickname: u.nickname, avatarUrl: u.avatarUrl, role: u.role, plan: u.plan, premiumUntil: u.premiumUntil, locale: u.locale };
  }

  async issue(user: { id: string; role: string }, device: { deviceName?: string; platform?: string; city?: string }, sessionId?: string) {
    const secret = randomBytes(36).toString('base64url');
    const data = { refreshHash: sha(secret), lastSeenAt: new Date() };
    const session = sessionId
      ? await this.db.session.update({ where: { id: sessionId }, data })
      : await this.db.session.create({
          data: { ...data, userId: user.id, deviceName: device.deviceName ?? 'Unknown device', platform: device.platform ?? 'android', city: device.city },
        });
    return {
      accessToken: this.jwt.sign({ sub: user.id, role: user.role, sid: session.id }),
      refreshToken: `${session.id}.${secret}`,
      expiresIn: 900,
    };
  }

  async register(b: Record<string, any>) {
    need(b, 'email', 'password', 'name');
    const email = String(b.email).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new BadRequestException('Please enter a valid email');
    if (String(b.password).length < 8) throw new BadRequestException('Password needs at least 8 characters');
    if (await this.db.user.findUnique({ where: { email } })) throw new BadRequestException('This email already has an account');
    const user = await this.db.user.create({
      data: {
        email, name: String(b.name).trim(), locale: b.locale === 'en' ? 'en' : 'bn',
        passwordHash: await argon2.hash(String(b.password)),
        profile: { create: {} },
      },
    });
    await logConsent(this.db, user.id, 'TERMS', true, 'signup');
    return { user: this.publicUser(user), onboardingDone: false, ...(await this.issue(user, b)) };
  }

  async login(b: Record<string, any>) {
    need(b, 'email', 'password');
    const user = await this.db.user.findUnique({ where: { email: String(b.email).trim().toLowerCase() }, include: { profile: true } });
    if (!user || !(await argon2.verify(user.passwordHash, String(b.password)))) throw new UnauthorizedException('Email or password is not right');
    if (user.status === 'SUSPENDED') throw new UnauthorizedException('This account is paused. Please contact support.');
    await this.db.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date(), deleteAfter: null } });
    return { user: this.publicUser(user), onboardingDone: user.profile?.onboardingDone ?? false, ...(await this.issue(user, b)) };
  }

  async refresh(token: string) {
    const [sid, secret] = String(token ?? '').split('.');
    const session = sid ? await this.db.session.findUnique({ where: { id: sid }, include: { user: true } }) : null;
    if (!session || session.revokedAt || !secret || session.refreshHash !== sha(secret)) throw new UnauthorizedException('Please sign in again');
    return this.issue(session.user, {}, session.id);
  }
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private db: Db) {}

  @Public() @Feature('core.auth') @Post('register') register(@Body() b: Record<string, any>) { return this.auth.register(b); }
  @Public() @Feature('core.auth') @Post('login') login(@Body() b: Record<string, any>) { return this.auth.login(b); }
  @Public() @Feature('core.auth') @Post('refresh') refresh(@Body() b: Record<string, any>) { return this.auth.refresh(b?.refreshToken); }

  /** Email delivery is not connected yet: these accept the request so the screens work end to end. */
  @Public() @Feature('core.auth') @Post('forgot') forgot() { return { ok: true }; }
  @Public() @Feature('core.auth') @Post('verify') verify(@Body() b: Record<string, any>) {
    if (String(b?.code ?? '').length !== 6) throw new BadRequestException('Enter the 6 digit code');
    return { ok: true };
  }

  @Feature('core.auth') @Post('logout') async logout(@Me() me: AuthUser) {
    await this.db.session.updateMany({ where: { id: me.sid }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  @Feature('core.auth') @Get('sessions') async sessions(@Me() me: AuthUser) {
    const rows = await this.db.session.findMany({ where: { userId: me.id, revokedAt: null }, orderBy: { lastSeenAt: 'desc' } });
    return rows.map((s) => ({ id: s.id, deviceName: s.deviceName, platform: s.platform, city: s.city, lastSeenAt: s.lastSeenAt, current: s.id === me.sid }));
  }

  @Feature('core.auth') @Delete('sessions/:id') async revoke(@Me() me: AuthUser, @Param('id') id: string) {
    const where = id === 'others' ? { userId: me.id, id: { not: me.sid } } : { userId: me.id, id };
    await this.db.session.updateMany({ where, data: { revokedAt: new Date() } });
    return { ok: true };
  }
}
