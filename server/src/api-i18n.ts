/**
 * Phase 3 M36 — admin-managed interface languages. The app writes every UI text as `t('English', 'বাংলা')`; another
 * language is a map from the English text to its translation, edited here. Missing strings stay English, and
 * server content stays Bangla/English until translated. A language shows "being reviewed" until a reviewer signs off.
 */
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AuthUser, Me, Public, Roles } from './common';
import { Db } from './db';
import { Feature, FeatureExempt } from './features';

export type UiKey = { en: string; bn: string; screen: string };
let KEYS: UiKey[] | null = null;
/** Every UI text in the app (extracted from the app source into data/i18n/keys.json). */
export function uiKeys(): UiKey[] {
  if (!KEYS) { try { KEYS = JSON.parse(readFileSync(join(process.cwd(), 'data', 'i18n', 'keys.json'), 'utf8')); } catch { KEYS = []; } }
  return KEYS!;
}
export function coverage(strings: Record<string, string>) {
  const keys = uiKeys();
  const done = keys.filter((k) => strings[k.en]?.trim()).length;
  return { done, total: keys.length, percent: keys.length ? Math.round((done / keys.length) * 100) : 0 };
}

@Controller('i18n')
export class I18nController {
  constructor(private db: Db) {}
  @Public() @Feature('platform.languages') @Get() async list() {
    const rows = await this.db.uiLocale.findMany({ where: { status: { in: ['REVIEW', 'PUBLISHED'] } }, orderBy: { code: 'asc' } });
    return rows.map((r) => ({ code: r.code, name: r.name, nativeName: r.nativeName, rtl: r.rtl, status: r.status, featureKey: r.featureKey, ...coverage(r.strings as any) }));
  }
  @Public() @Feature('platform.languages') @Get(':code') async one(@Param('code') code: string) {
    const r = await this.db.uiLocale.findUnique({ where: { code } });
    if (!r || r.status === 'DRAFT') throw new NotFoundException('Language not found');
    return { code: r.code, rtl: r.rtl, status: r.status, strings: r.strings, updatedAt: r.updatedAt };
  }
}

@FeatureExempt('admin')
@Roles('SUPER_ADMIN', 'ADMIN', 'PRODUCT_ADMIN')
@Controller('admin/locales')
export class LocalesAdminController {
  constructor(private db: Db) {}
  @Get() async list() {
    const rows = await this.db.uiLocale.findMany({ orderBy: { code: 'asc' } });
    return rows.map((r) => ({ ...r, strings: undefined, ...coverage(r.strings as any) }));
  }
  @Get(':code') async one(@Param('code') code: string) {
    const r = await this.db.uiLocale.findUnique({ where: { code } });
    if (!r) throw new NotFoundException('Not found');
    return { ...r, keys: uiKeys(), ...coverage(r.strings as any) };
  }
  @Post() async create(@Body() b: { code: string; name: string; nativeName: string; rtl?: boolean }) {
    const code = String(b?.code ?? '').trim().toLowerCase();
    if (!/^[a-z]{2,3}(-[a-z]{2})?$/.test(code) || ['bn', 'en'].includes(code)) throw new BadRequestException('Use a language code like hi, ur or ar');
    if (!b.name?.trim() || !b.nativeName?.trim()) throw new BadRequestException('Name and native name are needed');
    return this.db.uiLocale.create({ data: { code, name: b.name.trim(), nativeName: b.nativeName.trim(), rtl: !!b.rtl, status: 'DRAFT' } });
  }
  /** Merge translations: { "English text": "translation" }; an empty value removes it. */
  @Put(':code/strings') async strings(@Param('code') code: string, @Body() b: { strings: Record<string, string> }) {
    const r = await this.db.uiLocale.findUnique({ where: { code } });
    if (!r) throw new NotFoundException('Not found');
    if (!b?.strings || typeof b.strings !== 'object') throw new BadRequestException('Send { strings: { "English": "translation" } }');
    const s = { ...(r.strings as Record<string, string>) };
    for (const [k, v] of Object.entries(b.strings)) { if (typeof v !== 'string') continue; if (v.trim()) s[k] = v.trim().slice(0, 2000); else delete s[k]; }
    // a change after sign-off sends the language back to review
    const u = await this.db.uiLocale.update({ where: { code }, data: { strings: s, ...(r.status === 'PUBLISHED' ? { status: 'REVIEW', reviewedAt: null, reviewedBy: null } : {}) } });
    return { ...u, strings: undefined, ...coverage(s) };
  }
  @Post(':code/status') async status(@Me() me: AuthUser, @Param('code') code: string, @Body() b: { status: string; reviewer?: string }) {
    if (!['DRAFT', 'REVIEW', 'PUBLISHED'].includes(b?.status)) throw new BadRequestException('Unknown status');
    if (b.status === 'PUBLISHED' && !b.reviewer?.trim()) throw new BadRequestException('Name the reviewer who checked the translation');
    const u = await this.db.uiLocale.update({ where: { code }, data: { status: b.status, ...(b.status === 'PUBLISHED' ? { reviewedBy: `${b.reviewer!.trim()} (by ${me.id})`, reviewedAt: new Date() } : {}) } });
    return { ...u, strings: undefined };
  }
}
