import {
  BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata,
  UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';

export type L = { bn: string; en: string };
export const l = (en: string, bn: string): L => ({ en, bn });

export const Public = () => SetMetadata('isPublic', true);
export const Roles = (...roles: string[]) => SetMetadata('roles', roles);
/** Routes a Kid Mode phone may call (its token is scoped to one child and cannot reach anything else). */
export const KidOk = () => SetMetadata('kidOk', true);
export const KidOnly = () => (t: any, k?: any, d?: any) => { SetMetadata('kidOk', true)(t, k, d); SetMetadata('kidOnly', true)(t, k, d); };
export const ADMIN_ROLES = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN', 'PRODUCT_ADMIN', 'FINANCE_ADMIN'];
export const REVIEWER_ROLES = ['REVIEWER_MEDICAL', 'REVIEWER_FAITH'];

export interface AuthUser { id: string; role: string; sid: string; kid?: { session: string; child: string } }
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user);
export const Uid = createParamDecorator((_: unknown, ctx: ExecutionContext): string => ctx.switchToHttp().getRequest().user.id);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private jwt: JwtService) {}
  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const req = ctx.switchToHttp().getRequest();
    if (this.reflector.getAllAndOverride<boolean>('isPublic', targets)) {
      // Public routes still learn who is asking when a valid token comes along (feature map, share pages).
      const h: string = req.headers?.authorization ?? '';
      if (h.startsWith('Bearer ')) try { const p = this.jwt.verify<{ sub: string; role: string; sid: string }>(h.slice(7)); req.user = { id: p.sub, role: p.role, sid: p.sid }; } catch { /* anonymous */ }
      return true;
    }
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : (req.query?.access_token as string | undefined);
    if (!token) throw new UnauthorizedException('Sign in required');
    try {
      const p = this.jwt.verify<{ sub: string; role: string; sid: string; scope?: string; ks?: string; kc?: string }>(token);
      req.user = { id: p.sub, role: p.role, sid: p.sid, ...(p.scope === 'kid' ? { kid: { session: p.ks!, child: p.kc! } } : {}) } satisfies AuthUser;
    } catch {
      throw new UnauthorizedException('Session expired');
    }
    // A Kid Mode token only opens Kid Mode routes; it never acts as the parent anywhere else.
    if (req.user.kid && !this.reflector.getAllAndOverride<boolean>('kidOk', targets)) throw new ForbiddenException('Kid Mode');
    if (!req.user.kid && this.reflector.getAllAndOverride<boolean>('kidOnly', targets)) throw new ForbiddenException('Kid Mode only');
    const roles = this.reflector.getAllAndOverride<string[]>('roles', targets);
    if (roles?.length && !roles.includes(req.user.role)) throw new ForbiddenException('Not allowed');
    return true;
  }
}

/** Dates: every "day" is a calendar date in the user's time zone, stored as a UTC-midnight DATE. */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function todayStr(tz = 'Asia/Dhaka', at = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}
export function toDate(s: string): Date {
  if (!DATE_RE.test(s)) throw new BadRequestException(`Bad date: ${s}`);
  return new Date(`${s}T00:00:00.000Z`);
}
export const dstr = (d: Date): string => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return dstr(d);
}
export const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const dow = (s: string): number => toDate(s).getUTCDay();

/** Small RRULE subset: FREQ=DAILY[;INTERVAL=n], FREQ=WEEKLY;BYDAY=SA,SU,..., FREQ=ONCE (start date only) and FREQ=DUE */
export function ruleMatches(rrule: string, start: string, date: string): boolean {
  if (date < start) return false;
  const parts = Object.fromEntries(rrule.split(';').map((p) => p.split('=') as [string, string]));
  // UNTIL=YYYYMMDD: a course with an end (M49 medicines for 7 days); the last day is included.
  if (parts.UNTIL && date.replace(/-/g, '') > parts.UNTIL.slice(0, 8)) return false;
  // FREQ=DUE: shown every day from its due date until done (hifz revision); the due date moves on review.
  if (parts.FREQ === 'DUE') return true;
  if (parts.FREQ === 'ONCE') return date === start;
  if (parts.FREQ === 'WEEKLY') {
    const days = (parts.BYDAY ?? '').split(',').filter(Boolean);
    return days.length === 0 ? dow(date) === dow(start) : days.includes(DOW[dow(date)]);
  }
  const interval = Math.max(1, Number(parts.INTERVAL ?? 1));
  const diff = Math.round((toDate(date).getTime() - toDate(start).getTime()) / 86_400_000);
  return diff % interval === 0;
}

export function pick<T extends Record<string, unknown>>(body: T | undefined, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!body || typeof body !== 'object') return out;
  for (const f of fields) if (body[f] !== undefined) out[f] = body[f];
  return out;
}
export function need(body: Record<string, unknown> | undefined, ...fields: string[]) {
  for (const f of fields) {
    const v = body?.[f];
    if (v === undefined || v === null || v === '') throw new BadRequestException(`${f} is required`);
  }
}

/** Whole years from a YYYY-MM-DD birth date to today (null when not a valid date). */
export function ageOf(dob: string, at = new Date()): number | null {
  if (!DATE_RE.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  let a = at.getUTCFullYear() - y;
  if (at.getUTCMonth() + 1 < m || (at.getUTCMonth() + 1 === m && at.getUTCDate() < d)) a--;
  return a >= 0 && a < 130 ? a : null;
}
