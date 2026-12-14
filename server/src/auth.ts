import { logConsent } from './api-privacy';
import { BadRequestException, Body, Controller, Delete, Get, Injectable, Param, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { AuthUser, Me, Public, need } from './common';
import { Feature } from './features';
import { Db } from './db';
import { Integrations } from './integrations';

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
  constructor(private auth: AuthService, private db: Db, private ints: Integrations) {}

  /** Bangladeshi mobile number to +8801XXXXXXXXX, or null. */
  static phone(v: unknown): string | null {
    const d = String(v ?? '').replace(/\D/g, '');
    const local = d.startsWith('880') ? d.slice(3) : d.startsWith('0') ? d.slice(1) : d;
    return /^1[3-9]\d{8}$/.test(local) ? `+880${local}` : null;
  }

  /** Redesign (Figma 03-04, M46): sends a 6-digit sign-in code by SMS. Needs the admin's SMS gateway key
   *  (feature core.auth.phoneOtp turns on when it is saved). Without a LIVE gateway no SMS is sent; a development server returns the code as devCode. */
  @Public() @Feature('core.auth.phoneOtp') @Post('phone/start') async phoneStart(@Body() b: Record<string, any>) {
    const phone = AuthController.phone(b?.phone);
    if (!phone) throw new BadRequestException('Please enter a valid mobile number');
    const recent = await this.db.phoneCode.count({ where: { phone, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } } });
    if (recent >= 5) throw new BadRequestException('Too many codes. Please try again in an hour.');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.db.phoneCode.create({ data: { phone, codeHash: sha(`${phone}:${code}`), expiresAt: new Date(Date.now() + 5 * 60_000) } });
    const sms = await this.ints.get('sms');
    if (sms?.mode === 'LIVE' && sms.ready) {
      const v = sms.values;
      const text = b?.locale === 'en' ? `Your DayScore code is ${code}. It works for 5 minutes.` : `আপনার DayScore কোড ${code}। ৫ মিনিট কাজ করবে।`;
      // Generic gateway call: most Bangladeshi SMS APIs accept these form fields; the admin's URL may add its own.
      const r = await fetch(v.apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${v.apiKey}` },
        body: new URLSearchParams({ api_key: v.apiKey, senderid: v.senderId ?? '', number: phone.slice(1), message: text }) }).catch(() => null);
      if (!r?.ok) throw new BadRequestException('Could not send the code just now. Please try again.');
      return { ok: true, resendIn: 60 };
    }
    // The code is shown back only on a development server, never in production.
    return { ok: true, resendIn: 60, ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }) };
  }

  /** Checks the code and signs in; a new number gets a new account (onboarding then asks the name). */
  @Public() @Feature('core.auth.phoneOtp') @Post('phone/verify') async phoneVerify(@Body() b: Record<string, any>) {
    const phone = AuthController.phone(b?.phone);
    const code = String(b?.code ?? '').replace(/\D/g, '');
    if (!phone || code.length !== 6) throw new BadRequestException('Enter the 6 digit code');
    const row = await this.db.phoneCode.findFirst({ where: { phone }, orderBy: { createdAt: 'desc' } });
    if (!row || row.expiresAt < new Date() || row.tries >= 5) throw new BadRequestException('This code has expired. Ask for a new one.');
    if (row.codeHash !== sha(`${phone}:${code}`)) {
      await this.db.phoneCode.update({ where: { id: row.id }, data: { tries: { increment: 1 } } });
      throw new BadRequestException('That code is not right');
    }
    await this.db.phoneCode.deleteMany({ where: { phone } });
    let user = await this.db.user.findFirst({ where: { phone }, include: { profile: true } });
    let fresh = false;
    if (!user) {
      fresh = true;
      user = await this.db.user.create({
        data: { email: `${phone.slice(1)}@phone.dayscore.app`, phone, name: String(b?.name ?? '').trim() || phone, locale: b?.locale === 'en' ? 'en' : 'bn',
          passwordHash: await argon2.hash(randomBytes(24).toString('base64url')), profile: { create: {} } },
        include: { profile: true },
      });
      await logConsent(this.db, user.id, 'TERMS', true, 'signup-phone');
    }
    if (user.status === 'SUSPENDED') throw new UnauthorizedException('This account is paused. Please contact support.');
    await this.db.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date(), deleteAfter: null } });
    return { user: this.auth.publicUser(user), onboardingDone: user.profile?.onboardingDone ?? false, newUser: fresh, ...(await this.auth.issue(user, b)) };
  }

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
