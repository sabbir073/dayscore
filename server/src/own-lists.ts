// Master Part H.6: a person's own money categories, bazar groups and bazar items.
// Pure rules only: merging admin defaults with one person's changes, name checks and word matching.

export type CatRow = { id: string; userId: string | null; name: unknown; icon: string; share: number; type: string; sortOrder: number; kind: string; parentId: string | null; color: string | null };
export type PrefRow = { categoryId: string; hidden: boolean; sortOrder: number | null; icon: string | null; color: string | null; name: string | null };
export type Cat = { id: string; name: { en: string; bn: string }; icon: string; color: string | null; share: number; type: string; kind: string; parentId: string | null; sortOrder: number; own: boolean; hidden: boolean; renamed: boolean };

export const OWN_LIMITS = {
  maxCategories: 100,
  maxItems: 500,
  units: [
    { id: 'kg', en: 'kg', bn: 'কেজি' }, { id: 'g', en: 'g', bn: 'গ্রাম' }, { id: 'l', en: 'litre', bn: 'লিটার' }, { id: 'pc', en: 'piece', bn: 'পিস' },
    { id: 'pack', en: 'packet', bn: 'প্যাকেট' }, { id: 'dozen', en: 'dozen', bn: 'ডজন' }, { id: 'hali', en: 'hali (4)', bn: 'হালি' }, { id: 'bottle', en: 'bottle', bn: 'বোতল' },
  ],
};

/** Where entries go when their category is removed and the person names no other place. */
export const FALLBACK: Record<string, string> = { EXPENSE: 'cat_other', INCOME: 'cat_income-other', BAZAR: 'bz_other' };

/** Same name test in any script: case, spaces, hyphens and dots do not make a name new. */
export function norm(s: string): string {
  return (s ?? '').normalize('NFC').toLowerCase().replace(/[\s\-_.,/।]+/g, ' ').trim();
}

function names(v: unknown): { en: string; bn: string } {
  if (v && typeof v === 'object') { const o = v as Record<string, string>; const en = o.en ?? o.bn ?? ''; return { en, bn: o.bn ?? en }; }
  const s = String(v ?? ''); return { en: s, bn: s };
}

/** Admin defaults with this person's hide, order, icon, colour and name on top, then their own categories. */
export function mergeCats(rows: CatRow[], prefs: PrefRow[]): Cat[] {
  const pref = new Map(prefs.map((p) => [p.categoryId, p]));
  const out = rows.map((r): Cat => {
    const p = r.userId ? undefined : pref.get(r.id);
    return {
      id: r.id, name: p?.name ? { en: p.name, bn: p.name } : names(r.name), icon: p?.icon ?? r.icon, color: p?.color ?? r.color ?? null, share: r.share, type: r.type, kind: r.kind,
      parentId: r.parentId, sortOrder: p?.sortOrder ?? r.sortOrder, own: !!r.userId, hidden: p?.hidden ?? false, renamed: !!p?.name,
    };
  });
  const ids = new Set(out.map((c) => c.id));
  for (const c of out) if (c.parentId && !ids.has(c.parentId)) c.parentId = null;
  // A sub-category of a hidden category is hidden with it.
  const hidden = new Set(out.filter((c) => c.hidden).map((c) => c.id));
  for (const c of out) if (c.parentId && hidden.has(c.parentId)) c.hidden = true;
  return out.sort((a, b) => a.sortOrder - b.sortOrder || a.name.en.localeCompare(b.name.en));
}

/** The list a name must be unique in: same kind, same income/expense side, same parent. */
export function dupName(list: Cat[], name: string, at: { type: string; kind: string; parentId?: string | null; exceptId?: string }): Cat | null {
  const want = norm(name);
  if (!want) return null;
  return list.find((c) => c.id !== at.exceptId && c.kind === at.kind && c.type === at.type && (c.parentId ?? null) === (at.parentId ?? null) && (norm(c.name.en) === want || norm(c.name.bn) === want)) ?? null;
}

/** The top category of a row: budgets and report slices count a sub-category under its parent. */
export function rootOf(list: { id: string; parentId: string | null }[], id: string | null | undefined): string | null {
  if (!id) return null;
  const by = new Map(list.map((c) => [c.id, c]));
  let cur = by.get(id); let hops = 0;
  while (cur?.parentId && by.has(cur.parentId) && hops++ < 5) cur = by.get(cur.parentId);
  return cur?.id ?? id;
}

/**
 * Picks a category for a typed or spoken line such as "২০০ টাকা চা-নাস্তা".
 * A word the person used before wins (their own habit), then the longest category name found in the line.
 */
export function guessCategory(text: string, cats: Cat[], learned: { note: string; categoryId: string; n: number }[] = []): string | null {
  const line = norm(text.replace(/[0-9০-৯৳]+/g, ' ').replace(/টাকা|taka|tk/gi, ' '));
  if (!line) return null;
  const open = new Set(cats.filter((c) => !c.hidden).map((c) => c.id));
  let best: { id: string; score: number } | null = null;
  for (const l of learned) {
    const k = norm(l.note);
    if (!k || !open.has(l.categoryId)) continue;
    if (k === line || line.includes(k) || k.includes(line)) { const score = 1000 + l.n * 10 + k.length; if (!best || score > best.score) best = { id: l.categoryId, score }; }
  }
  for (const c of cats) {
    if (c.hidden || c.kind !== 'MONEY') continue;
    for (const nm of [c.name.en, c.name.bn]) {
      const k = norm(nm);
      if (k.length >= 2 && line.includes(k)) { const score = k.length + (c.own ? 0.5 : 0) + (c.parentId ? 0.25 : 0); if (!best || score > best.score) best = { id: c.id, score }; }
    }
  }
  return best?.id ?? null;
}

/** Budget lines after a category is removed: its amount joins the target line, nothing is lost. */
export function moveBudgetLines(lines: { categoryId: string; amount: string | number }[], from: string[], to: string): { categoryId: string; amount: string }[] {
  const out = new Map<string, number>();
  for (const l of lines) { const id = from.includes(l.categoryId) ? to : l.categoryId; out.set(id, (out.get(id) ?? 0) + Math.round(Number(l.amount) * 100)); }
  return [...out.entries()].map(([categoryId, p]) => ({ categoryId, amount: (p / 100).toFixed(2) }));
}

// ---- Family categories (H.6: "a family wallet or list they share") ------------------------------------------------------

export type FamCat = { id: string; name: { en: string; bn: string }; icon: string; own?: boolean; hidden?: boolean };
export type FamCatSettings = { own?: { id: string; name: { en: string; bn: string }; icon?: string }[]; hidden?: string[]; renamed?: Record<string, { en: string; bn: string }> };
/** These ids are written by the app itself (bazar mode, pocket money, savings goals, the fallback), so a family cannot hide or delete them. */
export const FAMILY_FIXED = ['bazar', 'pocket', 'savings', 'other'];
export const FAMILY_MAX_OWN = 30;

/** The family's list: the admin's defaults (renamed or hidden by the family) followed by the family's own. `all` keeps hidden rows so old entries still show a name. */
export function familyCats(defaults: { id: string; name: unknown; icon?: string }[], s: FamCatSettings | undefined, all = false): FamCat[] {
  const hidden = new Set((s?.hidden ?? []).filter((id) => !FAMILY_FIXED.includes(id)));
  const out: FamCat[] = defaults.map((d) => ({ id: d.id, name: s?.renamed?.[d.id] ?? names(d.name), icon: d.icon ?? 'circle-dot', ...(hidden.has(d.id) ? { hidden: true } : {}) }));
  const seen = new Set(out.map((c) => c.id));
  for (const o of s?.own ?? []) if (o?.id && !seen.has(o.id)) { seen.add(o.id); out.push({ id: o.id, name: names(o.name), icon: o.icon ?? 'circle-dot', own: true }); }
  // "Other" stays last so a new own category does not end up below it.
  const other = out.filter((c) => c.id === 'other');
  const rest = out.filter((c) => c.id !== 'other');
  return [...rest, ...other].filter((c) => all || !c.hidden);
}
export function familyDup(list: FamCat[], name: string, exceptId?: string): FamCat | null {
  const want = norm(name);
  if (!want) return null;
  return list.find((c) => c.id !== exceptId && (norm(c.name.en) === want || norm(c.name.bn) === want)) ?? null;
}
/** Budget lines of a family ({ cat, amount }) after one category is merged into another. */
export function moveFamilyLines(lines: { cat: string; amount: number }[], from: string, to: string): { cat: string; amount: number }[] {
  const out = new Map<string, number>();
  for (const l of lines) { const id = l.cat === from ? to : l.cat; out.set(id, (out.get(id) ?? 0) + Number(l.amount)); }
  return [...out.entries()].map(([cat, amount]) => ({ cat, amount }));
}
