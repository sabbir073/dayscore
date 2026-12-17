/**
 * M49 (Master F.4): matching the text read from a medicine photo against the registered medicine list, and the dose
 * timetable. Pure rules, no database. The app never proposes a dose: the schedule is only what the person picked.
 */
export type DrugRow = { id: string; brand: string; form: string; genericRaw: string; company: string };
export type Drug = DrugRow & { key: string; variant: string; generics: string[]; strength: string; nums: string[] };
export type Match = { drug: Drug; score: number; why: string[] };

const UNITS = new Set(['mg', 'ml', 'mcg', 'gm', 'g', 'iu', 'kg', 'l', 'w', 'v', 'vial', 'puff', 'dose']);
const FORMS = new Set(['tablet', 'tablets', 'tab', 'capsule', 'capsules', 'cap', 'caps', 'injection', 'inj', 'iv', 'im', 'syrup', 'suspension', 'susp', 'cream', 'ointment', 'gel', 'lotion', 'drop', 'drops', 'eye', 'ear', 'nasal', 'spray',
  'inhaler', 'solution', 'powder', 'sachet', 'suppository', 'infusion', 'oral', 'paediatric', 'pediatric', 'film', 'coated', 'fc', 'ec', 'bp', 'usp', 'ip', 'ph', 'eur']);
/** Words that tell two products of one brand apart ("Napa Extra", "Seclo DS"): kept, but outside the main key. */
const VARIANTS = new Set(['plus', 'extra', 'extend', 'ds', 'xr', 'sr', 'er', 'cr', 'mr', 'od', 'forte', 'max', 'rapid', 'one', 'duo', 'la', 'dt', 'mups', 'turbo', 'junior', 'kid', 'kids']);

export const norm = (s: string) => String(s ?? '').toLowerCase().replace(/[^a-z0-9.%]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean);
const isNum = (w: string) => /^\d+(\.\d+)?%?$/.test(w) || /^\d+(\.\d+)?(mg|ml|mcg|gm|g|iu)$/.test(w);

const SALTS = new Set(['hydrochloride', 'hcl', 'dihydrochloride', 'sodium', 'potassium', 'hemifumarate', 'fumarate', 'maleate', 'besylate', 'besilate', 'mesylate', 'tartrate', 'succinate', 'citrate', 'phosphate', 'sulphate', 'sulfate',
  'trihydrate', 'dihydrate', 'monohydrate', 'anhydrous', 'magnesium', 'acetate', 'propionate', 'furoate', 'bromide', 'hydrobromide', 'nitrate', 'axetil', 'proxetil', 'medoxomil', 'cilexetil', 'disoproxil', 'bp', 'usp', 'inn', 'ip']);
/** "metformin hydrochloride" -> "metformin": the name people and the summaries use. A name made only of such words is kept. */
export function baseGeneric(name: string) {
  const ws = name.split(' ').filter((w) => !SALTS.has(w));
  return (ws.length ? ws : name.split(' ')).join(' ');
}

/**
 * The registry writes names first, then strengths: "Caffeine + Paracetamol  65 mg + 500 mg". Older rows write
 * "Paracetamol 500 mg + Caffeine 65 mg". Both give generics [caffeine, paracetamol] and the strength text.
 */
export function parseGeneric(raw: string) {
  const text = String(raw ?? '').replace(/\u00a0/g, ' ').trim();
  const cut = text.search(/\s{2,}\d|\s\d[\d.,]*\s*(?:mg|ml|mcg|gm|g|iu|%|million|lac|unit|mmol|meq)\b/i);
  const namesPart = cut >= 0 ? text.slice(0, cut) : text;
  let strength = cut >= 0 ? text.slice(cut).replace(/\s+/g, ' ').trim() : '';
  const generics: string[] = [];
  for (const p of namesPart.split('+')) { const nm = norm(p).replace(/[.%]/g, '').replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim(); if (nm) generics.push(nm); }
  // Old style: more names after the first strength ("500 mg + Caffeine 65 mg").
  for (const m of strength.matchAll(/\+\s*([A-Za-z][A-Za-z ()-]{2,}?)\s+\d/g)) { const nm = norm(m[1]).trim(); if (nm && !UNITS.has(nm)) generics.push(nm); }
  strength = strength.replace(/\+\s*[A-Za-z][A-Za-z ()-]{2,}?\s+(?=\d)/g, '+ ');
  return { generics: [...new Set(generics)], strength };
}

/** Brand as printed in the registry ("Amphon -B 50 MG", "Napa Extra") -> key "amphonb", variant "extra". */
export function brandKey(brand: string) {
  const core: string[] = [], variant: string[] = [];
  for (const w of words(brand)) {
    if (isNum(w) || UNITS.has(w) || FORMS.has(w)) continue;
    (VARIANTS.has(w) && core.length ? variant : core).push(w.replace(/[.%]/g, ''));
  }
  return { key: core.join(''), variant: variant.join(' ') };
}

export function prepare(r: DrugRow): Drug {
  const g = parseGeneric(r.genericRaw), k = brandKey(r.brand);
  return { ...r, key: k.key, variant: k.variant, generics: g.generics, strength: g.strength, nums: (g.strength.match(/\d+(?:\.\d+)?/g) ?? []).map((x) => String(Number(x))) };
}

/** Edit distance with an early stop; letters OCR often confuses (0/o, 1/l/i, 5/s, rn/m) cost less. */
export function distance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const soft = (x: string, y: string) => { const p = x + y; return ['0o', 'o0', '1l', 'l1', '1i', 'i1', 'il', 'li', '5s', 's5', '8b', 'b8', 'uv', 'vu', 'ce', 'ec'].includes(p) ? 0.4 : 1; };
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : soft(a[i - 1], b[j - 1])));
      cur.push(v); if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** The candidate brand strings in the photo text: each word, and neighbours joined ("Ace Plus", "Am odis" split by glare). */
export function candidates(text: string): string[] {
  const out = new Set<string>();
  for (const line of String(text ?? '').split(/[\n\r|]+/)) {
    const ws = words(line).map((w) => w.replace(/[.%]/g, '')).filter((w) => w && !isNum(w) && !UNITS.has(w));
    for (let i = 0; i < ws.length; i++) {
      if (ws[i].length >= 3 && !FORMS.has(ws[i])) out.add(ws[i]);
      if (i + 1 < ws.length && !FORMS.has(ws[i]) && !FORMS.has(ws[i + 1]) && !VARIANTS.has(ws[i + 1]) && (ws[i] + ws[i + 1]).length >= 4) out.add(ws[i] + ws[i + 1]);
    }
  }
  return [...out];
}

/**
 * Best products for the text of one photo. Brand name carries most of the score; the strength, the generic name, the
 * variant word, the form and the company printed on the pack break ties between products of one brand.
 */
export function match(text: string, index: Map<string, Drug[]>, limit = 5): Match[] {
  const t = norm(text), tw = new Set(words(text).map((w) => w.replace(/[.%]/g, '')));
  const nums = new Set((t.match(/\d+(?:\.\d+)?/g) ?? []).map((x) => String(Number(x))));
  const cands = candidates(text);
  const long = [...tw].filter((x) => x.length >= 6);
  const first = new Set(candidates(String(text ?? '').split(/[\n\r|]+/).find((l) => l.trim()) ?? ''));
  const hits = new Map<string, { drug: Drug; brand: number }>();
  const take = (rows: Drug[] | undefined, brand: number) => { for (const d of rows ?? []) { const h = hits.get(d.id); if (!h || h.brand < brand) hits.set(d.id, { drug: d, brand }); } };
  for (const c of cands) take(index.get(c), 1);
  // Near misses: only against keys that share the first two letters or the same length band, so 39,000 rows stay fast.
  for (const c of cands) {
    if (c.length < 4) continue;
    for (const [key, rows] of index) {
      if (key.length < 4 || Math.abs(key.length - c.length) > 2 || (key[0] !== c[0] && key[1] !== c[1])) continue;
      const allow = c.length >= 8 ? 2 : 1;
      const d = distance(c, key, allow);
      if (d > 0 && d <= allow) take(rows, 1 - d / Math.max(c.length, key.length) - 0.08);
    }
  }
  const out: Match[] = [];
  for (const { drug, brand } of hits.values()) {
    const why = [brand === 1 ? 'brand' : 'brand~'];
    let score = brand * 60;
    const has = (g: string) => { const w = baseGeneric(g).split(' ')[0]; return tw.has(w) || (w.length >= 6 && long.some((x) => distance(x, w, 1) <= 1)); };
    if (drug.generics.length && drug.generics.every(has)) { score += 20; why.push('generic'); }
    else if (drug.generics.some(has)) { score += 10; why.push('generic~'); }
    if (drug.nums.length && drug.nums.every((n) => nums.has(n))) { score += 15; why.push('strength'); }
    else if (drug.nums.length && nums.size && !drug.nums.some((n) => nums.has(n))) score -= 8;
    const vw = drug.variant ? drug.variant.split(' ') : [];
    if (vw.length && vw.every((w) => tw.has(w))) { score += 8; why.push('variant'); }
    else if (vw.length) score -= 6;
    else if ([...VARIANTS].some((v) => tw.has(v)) && cands.includes(drug.key)) score -= 2;
    if (words(drug.form).some((w) => tw.has(w) || tw.has(w.slice(0, 3)))) { score += 4; why.push('form'); }
    const co = words(drug.company)[0];
    if (co && co.length >= 4 && tw.has(co)) { score += 5; why.push('company'); }
    if (first.has(drug.key)) { score += 5; why.push('first-line'); } // the brand is usually the first and biggest line
    if (/^(tablet|capsule)$/i.test(drug.form.trim())) score += 2; // most strips are tablets or capsules
    if (drug.key.length <= 3) score -= 10; // very short names match by accident
    out.push({ drug, score: Math.round(score * 10) / 10, why });
  }
  out.sort((a, b) => b.score - a.score || a.drug.brand.localeCompare(b.drug.brand));
  // One line per product as a person sees it (brand + strength + form); the registry has several pack sizes of each.
  const seen = new Set<string>();
  return out.filter((m) => { const k = `${m.drug.key}|${m.drug.variant}|${m.drug.nums.join('+')}|${norm(m.drug.form)}`; if (seen.has(k) || m.score < 40) return false; seen.add(k); return true; }).slice(0, limit);
}

export function indexOf(rows: DrugRow[]): Map<string, Drug[]> {
  const idx = new Map<string, Drug[]>();
  for (const r of rows) { const d = prepare(r); if (!d.key) continue; idx.set(d.key, [...(idx.get(d.key) ?? []), d]); }
  return idx;
}

// ---- the dose timetable --------------------------------------------------------------------------------------------

export type Slot = { key: string; time?: string | null; food?: 'BEFORE' | 'AFTER' | 'ANY' | null };
export type Schedule = { slots: Slot[]; days?: number | null; start?: string | null };
export const SLOT_MEAL: Record<string, 'BREAKFAST' | 'LUNCH' | 'DINNER'> = { MORNING: 'BREAKFAST', NOON: 'LUNCH', NIGHT: 'DINNER' };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Only what the person picked is kept: সকাল / দুপুর / রাত or their own clock times, before or after food, and for how many days. */
export function cleanSchedule(v: any): Schedule {
  const seen = new Set<string>(), slots: Slot[] = [];
  for (const s of (Array.isArray(v?.slots) ? v.slots : []).slice(0, 8)) {
    const named = ['MORNING', 'NOON', 'NIGHT'].includes(s?.key);
    const time = TIME.test(String(s?.time ?? '')) ? String(s.time) : null;
    if (!named && !time) continue;
    const key = named ? String(s.key) : `T${time!.replace(':', '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slots.push({ key, time, food: ['BEFORE', 'AFTER'].includes(s?.food) ? s.food : 'ANY' });
  }
  const days = Number(v?.days);
  return { slots, days: Number.isFinite(days) && days >= 1 ? Math.min(365, Math.round(days)) : null, start: /^\d{4}-\d{2}-\d{2}$/.test(String(v?.start ?? '')) ? String(v.start) : null };
}

/**
 * Where a dose sits in the day. A named slot follows the meal: "after breakfast" moves when the breakfast time moves.
 * BEFORE = 30 minutes before the meal, AFTER = 15 minutes after it starts being eaten (meal + 30), ANY = with the meal.
 */
export function placeSlot(s: Slot): { anchor: string; offsetMin: number; time: string | null } {
  if (s.time && !SLOT_MEAL[s.key]) return { anchor: 'CLOCK', offsetMin: 0, time: s.time };
  if (s.time) return { anchor: 'CLOCK', offsetMin: 0, time: s.time };
  return { anchor: SLOT_MEAL[s.key], offsetMin: s.food === 'BEFORE' ? -30 : s.food === 'AFTER' ? 30 : 0, time: null };
}

/** Taken / planned over a period. Doses the person skipped with "doctor said stop" style reasons still count as planned. */
export function adherence(logs: { status: string }[], planned: number) {
  const taken = logs.filter((l) => l.status === 'DONE' || l.status === 'DONE_LATE').length;
  const skipped = logs.filter((l) => l.status === 'RESTED').length;
  const total = Math.max(planned, taken + skipped);
  return { taken, skipped, missed: Math.max(0, total - taken - skipped), planned: total, percent: total ? Math.round((taken / total) * 100) : null };
}
