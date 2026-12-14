import { logConsent } from './api-privacy';
import { BadRequestException, Body, Controller, Delete, Get, Injectable, Param, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { AuthUser, Me, Public, need } from './common';
import { Feature } from './features';
import { Db } from './db';
import { Integrations } from './integrations';
import { Features } from './features';
import { codeMail, sendMail } from './mailer';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class AuthService {
  constructor(private db: Db, private jwt: JwtService, private ints: Integrations, private features: Features) {}

  publicUser(u: { id: string; email: string; name: string; nickname: string | null; avatarUrl: string | null; role: string; plan: string; premiumUntil: Date | null; locale: string; emailVerifiedAt?: Date | null }) {
    return { id: u.id, email: u.email, name: u.name, nickname: u.nickname, avatarUrl: u.avatarUrl, role: u.role, plan: u.plan, premiumUntil: u.premiumUntil, locale: u.locale,
      emailVerified: !!u.emailVerifiedAt || u.email.endsWith('@phone.dayscore.app') };
  }

  /** Sends a 6-digit email code (VERIFY or RESET). Returns the code only on a development server when no live provider is set. */
  async sendCode(email: string, purpose: 'VERIFY' | 'RESET', locale: string): Promise<string | undefined> {
    const recent = await this.db.emailCode.count({ where: { email, purpose, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } } });
    if (recent >= 5) throw new BadRequestException('Too many codes. Please try again in an hour.');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.db.emailCode.create({ data: { email, purpose, codeHash: sha(`${email}:${purpose}:${code}`), expiresAt: new Date(Date.now() + 15 * 60_000) } });
    const mail = await this.ints.get('email');
    if (mail?.mode === 'LIVE' && mail.ready) {
      const m = codeMail(locale, purpose, code);
      if (!(await sendMail(mail, email, m.subject, m.text))) throw new BadRequestException('Could not send the email just now. Please try again.');
      return undefined;
    }
    return process.env.NODE_ENV === 'production' ? undefined : code;
  }

  /** Checks a code; on success all codes of that kind for the address are used up. */
  async checkCode(email: string, purpose: 'VERIFY' | 'RESET', code: string) {
    const c = String(code ?? '').replace(/\D/g, '');
    if (c.length !== 6) throw new BadRequestException('Enter the 6 digit code');
    const row = await this.db.emailCode.findFirst({ where: { email, purpose }, orderBy: { createdAt: 'desc' } });
    if (!row || row.expiresAt < new Date() || row.tries >= 5) throw new BadRequestException('This code has expired. Ask for a new one.');
    if (row.codeHash !== sha(`${email}:${purpose}:${c}`)) {
      await this.db.emailCode.update({ where: { id: row.id }, data: { tries: { increment: 1 } } });
      throw new BadRequestException('That code is not right');
    }
    await this.db.emailCode.deleteMany({ where: { email, purpose } });
  }

  /** Email verification is asked for only while the admin has it on and an email provider is saved. */
  verifyOn() { return this.features.isOn(null, 'core.auth.emailVerify'); }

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
    const devCode = (await this.verifyOn()) ? await this.sendCode(email, 'VERIFY', user.locale).catch(() => undefined) : undefined;
    return { user: this.publicUser(user), onboardingDone: false, ...(devCode ? { devCode } : {}), ...(await this.issue(user, b)) };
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

  /** Password reset by email code. Always answers ok so nobody can test which emails have accounts. */
  @Public() @Feature('core.auth') @Post('forgot') async forgot(@Body() b: Record<string, any>) {
    const email = String(b?.to ?? b?.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new BadRequestException('Please enter the email of your account');
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user || email.endsWith('@phone.dayscore.app')) return { ok: true };
    const devCode = await this.auth.sendCode(email, 'RESET', b?.locale ?? user.locale);
    return { ok: true, ...(devCode ? { devCode } : {}) };
  }
  @Public() @Feature('core.auth') @Post('reset') async reset(@Body() b: Record<string, any>) {
    const email = String(b?.to ?? b?.email ?? '').trim().toLowerCase();
    if (String(b?.password ?? '').length < 8) throw new BadRequestException('Password needs at least 8 characters');
    await this.auth.checkCode(email, 'RESET', b?.code);
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('This code has expired. Ask for a new one.');
    // The code proves the address, so a reset also verifies it; every old session is signed out.
    await this.db.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(String(b.password)), emailVerifiedAt: user.emailVerifiedAt ?? new Date() } });
    await this.db.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }
  /** Older app builds: kept so their screens still get an answer. */
  @Public() @Feature('core.auth') @Post('verify') verify(@Body() b: Record<string, any>) {
    if (String(b?.code ?? '').length !== 6) throw new BadRequestException('Enter the 6 digit code');
    return { ok: true };
  }

  /** Email verification for the signed-in person (redesign): resend and confirm the 6-digit code. */
  @Feature('core.auth') @Post('email/send') async emailSend(@Me() me: AuthUser) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: me.id } });
    if (user.emailVerifiedAt) return { ok: true, verified: true };
    const devCode = await this.auth.sendCode(user.email, 'VERIFY', user.locale);
    return { ok: true, resendIn: 60, ...(devCode ? { devCode } : {}) };
  }
  @Feature('core.auth') @Post('email/verify') async emailVerify(@Me() me: AuthUser, @Body() b: Record<string, any>) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!user.emailVerifiedAt) {
      await this.auth.checkCode(user.email, 'VERIFY', b?.code);
      await this.db.user.update({ where: { id: me.id }, data: { emailVerifiedAt: new Date() } });
    }
    return { ok: true, verified: true };
  }

  /** Google sign-in: the app sends Google's ID token; Google's tokeninfo checks it, and its audience must be one of the admin's client ids.
   *  An existing account with the same verified email is linked; otherwise a new account is made. */
  @Public() @Feature('core.auth.google') @Post('google') async google(@Body() b: Record<string, any>) {
    const g = await this.ints.get('google');
    if (!g?.ready) throw new BadRequestException('Google sign-in is not set up yet');
    const idToken = String(b?.idToken ?? '');
    if (idToken.length < 20) throw new BadRequestException('Google sign-in did not finish. Please try again.');
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`).catch(() => null);
    const info = r?.ok ? ((await r.json()) as Record<string, string>) : null;
    const auds = [g.values.webClientId, g.values.androidClientId, g.values.iosClientId].filter(Boolean);
    if (!info || !auds.includes(info.aud) || !['accounts.google.com', 'https://accounts.google.com'].includes(info.iss) || Number(info.exp) * 1000 < Date.now())
      throw new UnauthorizedException('Google sign-in could not be checked. Please try again.');
    if (String(info.email_verified) !== 'true' || !info.email) throw new UnauthorizedException('Your Google account email is not verified');
    const email = info.email.toLowerCase();
    let user = await this.db.user.findUnique({ where: { googleSub: info.sub }, include: { profile: true } })
      ?? await this.db.user.findUnique({ where: { email }, include: { profile: true } });
    let fresh = false;
    if (user) {
      user = await this.db.user.update({ where: { id: user.id }, data: { googleSub: info.sub, emailVerifiedAt: user.emailVerifiedAt ?? new Date(), avatarUrl: user.avatarUrl ?? info.picture ?? null, lastActiveAt: new Date(), deleteAfter: null }, include: { profile: true } });
    } else {
      fresh = true;
      user = await this.db.user.create({
        data: { email, googleSub: info.sub, emailVerifiedAt: new Date(), name: info.name || email.split('@')[0], avatarUrl: info.picture ?? null, locale: b?.locale === 'en' ? 'en' : 'bn',
          passwordHash: await argon2.hash(randomBytes(24).toString('base64url')), profile: { create: {} } },
        include: { profile: true },
      });
      await logConsent(this.db, user.id, 'TERMS', true, 'signup-google');
    }
    if (user.status === 'SUSPENDED') throw new UnauthorizedException('This account is paused. Please contact support.');
    return { user: this.auth.publicUser(user), onboardingDone: user.profile?.onboardingDone ?? false, newUser: fresh, ...(await this.auth.issue(user, b)) };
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
