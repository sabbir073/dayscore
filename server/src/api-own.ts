// Master Part H.6: the person's own categories, sub-categories, bazar groups and bazar items.
// Admin defaults stay for everyone; every change here belongs to one person only.
import { BadRequestException, Body, Controller, Delete, Get, Injectable, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { Uid } from './common';
import { Db } from './db';
import { Feature } from './features';
import { FALLBACK, OWN_LIMITS, dupName, guessCategory, mergeCats, moveBudgetLines, norm, type Cat } from './own-lists';

const KINDS = ['MONEY', 'BAZAR'];
const COLOR = /^#[0-9a-fA-F]{6}$/;
const clean = (s: unknown, max = 40) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

@Injectable()
export class OwnLists {
  constructor(private db: Db) {}

  async limits() {
    const v = ((await this.db.appConfig.findUnique({ where: { key: 'money.ownLists' } }))?.value ?? {}) as Partial<typeof OWN_LIMITS>;
    return { ...OWN_LIMITS, ...v, units: Array.isArray(v.units) && v.units.length ? v.units : OWN_LIMITS.units };
  }

  /** Everything this person can pick from: defaults with their changes, then their own. Hidden rows stay in, marked. */
  async cats(uid: string, kind?: string): Promise<Cat[]> {
    const [rows, prefs] = await Promise.all([
      this.db.finCategory.findMany({ where: { OR: [{ userId: null }, { userId: uid }], ...(kind ? { kind } : {}) } }),
      this.db.userCategoryPref.findMany({ where: { userId: uid } }),
    ]);
    return mergeCats(rows, prefs);
  }

  async one(uid: string, id: string) {
    const c = (await this.cats(uid)).find((x) => x.id === id);
    if (!c) throw new NotFoundException('Category not found.');
    return c;
  }

  /** Ids of a category and its sub-categories. */
  tree(list: Cat[], id: string) { return [id, ...list.filter((c) => c.parentId === id).map((c) => c.id)]; }

  async usage(uid: string, ids: string[]) {
    const [tx, rules, items, list, budgets] = await Promise.all([
      this.db.transaction.count({ where: { userId: uid, categoryId: { in: ids } } }),
      this.db.recurringRule.count({ where: { userId: uid, categoryId: { in: ids } } }),
      this.db.userItem.count({ where: { userId: uid, categoryId: { in: ids } } }),
      this.db.shoppingItem.count({ where: { userId: uid, group: { in: ids } } }),
      this.db.budget.findMany({ where: { userId: uid }, select: { lines: true } }),
    ]);
    const lines = budgets.filter((b) => ((b.lines ?? []) as { categoryId: string }[]).some((l) => ids.includes(l.categoryId))).length;
    return { transactions: tx, recurring: rules, items, shopping: list, budgets: lines, entries: tx + rules + items + list + lines };
  }
}

@Controller('finance')
export class OwnListsController {
  constructor(private db: Db, private own: OwnLists) {}

  @Feature('money.ownLists') @Get('categories') async list(@Uid() uid: string, @Query('kind') kind?: string) {
    const [cats, lim, mine] = await Promise.all([this.own.cats(uid, KINDS.includes(kind ?? '') ? kind : undefined), this.own.limits(), this.db.finCategory.count({ where: { userId: uid } })]);
    return { categories: cats, units: lim.units, limit: lim.maxCategories, used: mine };
  }

  @Feature('money.ownLists') @Post('categories') async add(@Uid() uid: string, @Body() b: Record<string, any>) {
    const name = clean(b.name);
    if (name.length < 1) throw new BadRequestException('Write a name.');
    const cats = await this.own.cats(uid);
    const parent = b.parentId ? cats.find((c) => c.id === b.parentId) : null;
    if (b.parentId && !parent) throw new NotFoundException('Category not found.');
    if (parent?.parentId) throw new BadRequestException('A sub-category cannot have its own sub-category.');
    const kind = parent?.kind ?? (KINDS.includes(b.kind) ? b.kind : 'MONEY');
    const type = parent?.type ?? (kind === 'MONEY' && b.type === 'INCOME' ? 'INCOME' : 'EXPENSE');
    if (dupName(cats, name, { type, kind, parentId: parent?.id ?? null })) throw new BadRequestException('You already have a category with this name.');
    const lim = await this.own.limits();
    if ((await this.db.finCategory.count({ where: { userId: uid } })) >= lim.maxCategories) throw new BadRequestException(`You can make up to ${lim.maxCategories} categories of your own.`);
    const last = Math.max(0, ...cats.filter((c) => c.kind === kind && c.type === type).map((c) => c.sortOrder));
    const row = await this.db.finCategory.create({ data: {
      userId: uid, name: { en: name, bn: name }, icon: clean(b.icon, 30) || parent?.icon || 'circle', color: COLOR.test(b.color ?? '') ? b.color : parent?.color ?? null,
      type: type as any, kind, parentId: parent?.id ?? null, sortOrder: last + 1,
    } });
    return { id: row.id, categories: await this.own.cats(uid) };
  }

  /** Own category: the row changes. Admin default: only this person's view of it changes. */
  @Feature('money.ownLists') @Patch('categories/:id') async edit(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const cats = await this.own.cats(uid);
    const c = cats.find((x) => x.id === id);
    if (!c) throw new NotFoundException('Category not found.');
    const name = b.name === undefined ? undefined : clean(b.name);
    if (name !== undefined) {
      if (!name && c.own) throw new BadRequestException('Write a name.');
      if (name && dupName(cats, name, { type: c.type, kind: c.kind, parentId: c.parentId, exceptId: id })) throw new BadRequestException('You already have a category with this name.');
    }
    const icon = b.icon === undefined ? undefined : clean(b.icon, 30) || 'circle';
    const color = b.color === undefined ? undefined : COLOR.test(b.color ?? '') ? (b.color as string) : null;
    if (c.own) {
      await this.db.finCategory.update({ where: { id }, data: { ...(name ? { name: { en: name, bn: name } } : {}), ...(icon ? { icon } : {}), ...(color !== undefined ? { color } : {}) } });
      // An own category is hidden through the same per-person row as a default.
      if (b.hidden !== undefined) await this.pref(uid, id, { hidden: !!b.hidden });
    } else {
      if (b.hidden && FALLBACK[c.kind === 'BAZAR' ? 'BAZAR' : c.type] === id) throw new BadRequestException('This one catches entries without a category, so it stays.');
      await this.pref(uid, id, { ...(name !== undefined ? { name: name || null } : {}), ...(icon ? { icon } : {}), ...(color !== undefined ? { color } : {}), ...(b.hidden !== undefined ? { hidden: !!b.hidden } : {}) });
    }
    return { categories: await this.own.cats(uid) };
  }

  private pref(userId: string, categoryId: string, data: Record<string, unknown>) {
    return this.db.userCategoryPref.upsert({ where: { userId_categoryId: { userId, categoryId } }, create: { userId, categoryId, ...data }, update: data });
  }

  /** Puts a default back exactly as the admin made it. */
  @Feature('money.ownLists') @Post('categories/:id/reset') async reset(@Uid() uid: string, @Param('id') id: string) {
    await this.db.userCategoryPref.deleteMany({ where: { userId: uid, categoryId: id } });
    return { categories: await this.own.cats(uid) };
  }

  @Feature('money.ownLists') @Post('categories/order') async order(@Uid() uid: string, @Body() b: { ids?: string[] }) {
    const cats = await this.own.cats(uid);
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => cats.some((c) => c.id === x)).slice(0, 400);
    await this.db.$transaction(ids.map((id, i) => {
      const c = cats.find((x) => x.id === id)!;
      return c.own ? this.db.finCategory.update({ where: { id }, data: { sortOrder: i } }) : this.pref(uid, id, { sortOrder: i });
    }));
    return { categories: await this.own.cats(uid) };
  }

  @Feature('money.ownLists') @Get('categories/:id/usage') async usage(@Uid() uid: string, @Param('id') id: string) {
    const cats = await this.own.cats(uid);
    if (!cats.some((c) => c.id === id)) throw new NotFoundException('Category not found.');
    return this.own.usage(uid, this.own.tree(cats, id));
  }

  /** Only the person's own categories can be removed (a default is hidden instead). Entries move first; nothing is lost. */
  @Feature('money.ownLists') @Delete('categories/:id') async remove(@Uid() uid: string, @Param('id') id: string, @Query('moveTo') moveTo?: string) {
    const cats = await this.own.cats(uid);
    const c = cats.find((x) => x.id === id);
    if (!c) throw new NotFoundException('Category not found.');
    if (!c.own) throw new BadRequestException('A built-in category can be hidden, not deleted.');
    const ids = this.own.tree(cats, id);
    const side = c.kind === 'BAZAR' ? 'BAZAR' : c.type;
    const target = cats.find((x) => x.id === (moveTo || c.parentId || FALLBACK[side]) && !ids.includes(x.id) && x.kind === c.kind && x.type === c.type) ?? cats.find((x) => x.id === FALLBACK[side]);
    if (!target) throw new BadRequestException('Pick where the entries should go.');
    const budgets = await this.db.budget.findMany({ where: { userId: uid } });
    const moved = await this.own.usage(uid, ids);
    await this.db.$transaction([
      this.db.transaction.updateMany({ where: { userId: uid, categoryId: { in: ids } }, data: { categoryId: target.id } }),
      this.db.recurringRule.updateMany({ where: { userId: uid, categoryId: { in: ids } }, data: { categoryId: target.id } }),
      this.db.userItem.updateMany({ where: { userId: uid, categoryId: { in: ids } }, data: { categoryId: target.id } }),
      this.db.shoppingItem.updateMany({ where: { userId: uid, group: { in: ids } }, data: { group: target.id } }),
      ...budgets.filter((bg) => ((bg.lines ?? []) as { categoryId: string }[]).some((l) => ids.includes(l.categoryId)))
        .map((bg) => this.db.budget.update({ where: { id: bg.id }, data: { lines: moveBudgetLines(bg.lines as any, ids, target.id) } })),
      this.db.userCategoryPref.deleteMany({ where: { userId: uid, categoryId: { in: ids } } }),
      this.db.finCategory.deleteMany({ where: { userId: uid, id: { in: ids } } }),
    ]);
    return { movedTo: target.id, moved: moved.entries, categories: await this.own.cats(uid) };
  }

  /** "২০০ টাকা চা-নাস্তা": finds the category from the person's own names and the notes they used before. */
  @Feature('money.ownLists') @Post('categories/guess') async guess(@Uid() uid: string, @Body() b: { text?: string; type?: string }) {
    const text = clean(b.text, 120);
    if (!text) return { categoryId: null };
    const type = b.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const cats = (await this.own.cats(uid, 'MONEY')).filter((c) => c.type === type);
    const past = await this.db.transaction.groupBy({ by: ['note', 'categoryId'], where: { userId: uid, type: type as any, note: { not: '' }, categoryId: { not: null } }, _count: { _all: true }, orderBy: { _count: { note: 'desc' } }, take: 300 });
    const learned = past.filter((p) => norm(p.note).length >= 2).map((p) => ({ note: p.note, categoryId: p.categoryId as string, n: p._count._all }));
    return { categoryId: guessCategory(text, cats, learned) };
  }

  // ---- Bazar items -------------------------------------------------------------------------------------------------

  /** Search for the shopping list: the person's own items first, then the admin's staples. `often` feeds the "প্রায়ই" chips. */
  @Feature('money.ownLists') @Get('items') async items(@Uid() uid: string, @Query('q') q?: string) {
    const want = norm(q ?? '');
    const [mine, staples, lim] = await Promise.all([
      this.db.userItem.findMany({ where: { userId: uid }, orderBy: [{ uses: 'desc' }, { createdAt: 'desc' }] }),
      this.db.bazarStaple.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.own.limits(),
    ]);
    const own = mine.map((m) => ({ id: m.id, name: m.name, unit: m.unit, price: m.price === null ? null : Number(m.price), categoryId: m.categoryId, uses: m.uses, own: true }));
    const taken = new Set(own.map((o) => norm(o.name)));
    const base = staples.map((s) => { const nm = s.name as { en?: string; bn?: string }; return { id: `staple:${s.id}`, name: nm, unit: s.unit, price: s.pricePerUnit || null, categoryId: null, uses: 0, own: false }; })
      .filter((s) => !taken.has(norm(s.name.bn ?? '')) && !taken.has(norm(s.name.en ?? '')));
    const hit = (nm: unknown) => !want || (typeof nm === 'string' ? norm(nm).includes(want) : norm((nm as any).en ?? '').includes(want) || norm((nm as any).bn ?? '').includes(want));
    return { often: own.filter((o) => o.uses > 0).slice(0, 10), items: [...own.filter((o) => hit(o.name)), ...base.filter((s) => hit(s.name))].slice(0, 60), units: lim.units, limit: lim.maxItems, used: own.length };
  }

  private async itemData(uid: string, b: Record<string, any>, exceptId?: string) {
    const name = clean(b.name, 60);
    if (!name) throw new BadRequestException('Write the item name.');
    const same = await this.db.userItem.findMany({ where: { userId: uid }, select: { id: true, name: true } });
    if (same.some((s) => s.id !== exceptId && norm(s.name) === norm(name))) throw new BadRequestException('This item is already in your list.');
    const price = b.price === null || b.price === undefined || b.price === '' ? null : Number(b.price);
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999)) throw new BadRequestException('Check the price.');
    const categoryId = b.categoryId ? (await this.own.cats(uid, 'BAZAR')).find((c) => c.id === b.categoryId)?.id ?? null : null;
    return { name, unit: clean(b.unit, 20), price: price === null ? null : price.toFixed(2), categoryId };
  }

  @Feature('money.ownLists') @Post('items') async addItem(@Uid() uid: string, @Body() b: Record<string, any>) {
    const data = await this.itemData(uid, b);
    const lim = await this.own.limits();
    if ((await this.db.userItem.count({ where: { userId: uid } })) >= lim.maxItems) throw new BadRequestException(`You can keep up to ${lim.maxItems} items of your own.`);
    const row = await this.db.userItem.create({ data: { userId: uid, ...data } });
    if (b.toList) await this.toList(uid, row.id, b.qty);
    return { id: row.id };
  }

  @Feature('money.ownLists') @Patch('items/:id') async editItem(@Uid() uid: string, @Param('id') id: string, @Body() b: Record<string, any>) {
    const row = await this.db.userItem.findFirst({ where: { id, userId: uid } });
    if (!row) throw new NotFoundException('Item not found.');
    await this.db.userItem.update({ where: { id }, data: await this.itemData(uid, { name: row.name, unit: row.unit, price: row.price, categoryId: row.categoryId, ...b }, id) });
    return { ok: true };
  }

  @Feature('money.ownLists') @Delete('items/:id') async removeItem(@Uid() uid: string, @Param('id') id: string) {
    await this.db.userItem.deleteMany({ where: { id, userId: uid } });
    return { ok: true };
  }

  /** Puts an item on the shopping list. A staple picked for the first time becomes the person's own item, so it shows in "often". */
  @Feature('money.ownLists') @Post('items/:id/list') async list1(@Uid() uid: string, @Param('id') id: string, @Body() b: { qty?: string | number }) {
    return this.toList(uid, id, b?.qty);
  }

  private async toList(uid: string, id: string, qty?: string | number) {
    let item = id.startsWith('staple:') ? null : await this.db.userItem.findFirst({ where: { id, userId: uid } });
    if (!item && id.startsWith('staple:')) {
      const s = await this.db.bazarStaple.findUnique({ where: { id: id.slice(7) } });
      if (!s) throw new NotFoundException('Item not found.');
      const lang = (await this.db.user.findUnique({ where: { id: uid }, select: { locale: true } }))?.locale ?? 'bn';
      const nm = s.name as { en?: string; bn?: string };
      const name = (lang === 'en' ? nm.en : nm.bn) ?? nm.en ?? nm.bn ?? '';
      item = await this.db.userItem.findFirst({ where: { userId: uid, name } })
        ?? await this.db.userItem.create({ data: { userId: uid, name, unit: s.unit, price: s.pricePerUnit ? String(s.pricePerUnit) : null, categoryId: STAPLE_GROUP[s.group] ?? null } });
    }
    if (!item) throw new NotFoundException('Item not found.');
    const amount = clean(qty, 12) || '1';
    const n = Number(amount);
    const row = await this.db.shoppingItem.create({ data: {
      userId: uid, title: item.name, qty: amount, unit: item.unit, group: item.categoryId ?? FALLBACK.BAZAR,
      price: item.price === null ? null : (Number(item.price) * (Number.isFinite(n) && n > 0 ? n : 1)).toFixed(2),
    } });
    await this.db.userItem.update({ where: { id: item.id }, data: { uses: { increment: 1 } } });
    return { id: row.id };
  }
}

/** Admin staple groups mapped to the default bazar groups. */
const STAPLE_GROUP: Record<string, string> = { DRY: 'bz_rice', FRESH: 'bz_veg', HOUSEHOLD: 'bz_home' };
