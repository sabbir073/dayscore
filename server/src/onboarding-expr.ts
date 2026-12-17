/**
 * M46 B.1: the `showIf` rule of an onboarding question, written by admin, evaluated without eval().
 * Grammar: or := and ('||' and)* ; and := not ('&&' not)* ; not := '!' not | cmp ;
 * cmp := value (('=='|'!='|'>='|'<='|'>'|'<') value | 'in' list | 'has' value)? ; value := number | 'string' | ident | '(' or ')'
 * Identifiers are answer keys (and computed ones such as age). `has` tests a list answer: conditions has 'DIABETES'.
 * An unknown identifier is null, so a rule about an unanswered question is simply false.
 */
type Tok = { t: 'num' | 'str' | 'id' | 'op'; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '>=', '<=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('<>!()[],'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === "'" || c === '"') {
      const j = src.indexOf(c, i + 1);
      if (j < 0) throw new Error('Unclosed text in rule');
      out.push({ t: 'str', v: src.slice(i + 1, j) }); i = j + 1; continue;
    }
    const num = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: 'num', v: num[0] }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][\w.]*/.exec(src.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    throw new Error(`Unexpected "${c}" in rule`);
  }
  return out;
}

export function evalRule(src: string | null | undefined, vars: Record<string, unknown>): boolean {
  if (!src || !src.trim()) return true;
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v?: string) => {
    const t = toks[p++];
    if (!t || (v !== undefined && t.v !== v)) throw new Error(`Expected ${v ?? 'a value'} in rule`);
    return t;
  };
  const get = (name: string): unknown => name.split('.').reduce<any>((o, k) => (o == null ? null : o[k]), vars) ?? null;
  const value = (): unknown => {
    const t = eat();
    if (t.t === 'num') return Number(t.v);
    if (t.t === 'str') return t.v;
    if (t.t === 'id') return t.v === 'true' ? true : t.v === 'false' ? false : t.v === 'null' ? null : get(t.v);
    if (t.v === '(') { const v = or(); eat(')'); return v; }
    if (t.v === '[') {
      const list: unknown[] = [];
      while (peek() && peek().v !== ']') { list.push(value()); if (peek()?.v === ',') p++; }
      eat(']');
      return list;
    }
    throw new Error(`Unexpected "${t.v}" in rule`);
  };
  const cmp = (): unknown => {
    const a = value();
    const t = peek();
    if (!t) return a;
    if (t.t === 'op' && ['==', '!=', '>=', '<=', '>', '<'].includes(t.v)) {
      p++;
      const b = value();
      switch (t.v) {
        case '==': return a === b || (a != null && b != null && String(a) === String(b));
        case '!=': return !(a === b || (a != null && b != null && String(a) === String(b)));
        default: {
          if (a == null || b == null) return false;
          const x = Number(a), y = Number(b);
          return t.v === '>=' ? x >= y : t.v === '<=' ? x <= y : t.v === '>' ? x > y : x < y;
        }
      }
    }
    if (t.t === 'id' && t.v === 'in') { p++; const list = value(); return Array.isArray(list) && list.some((x) => String(x) === String(a)); }
    if (t.t === 'id' && t.v === 'has') { p++; const b = value(); return Array.isArray(a) && a.some((x) => String(x) === String(b)); }
    return a;
  };
  const not = (): unknown => (peek()?.v === '!' ? (p++, !truthy(not())) : cmp());
  const and = (): unknown => { let v = not(); while (peek()?.v === '&&') { p++; const r = not(); v = truthy(v) && truthy(r); } return v; };
  const or = (): unknown => { let v = and(); while (peek()?.v === '||') { p++; const r = and(); v = truthy(v) || truthy(r); } return v; };
  const out = or();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}" in rule`);
  return truthy(out);
}

const truthy = (v: unknown) => !(v === false || v == null || v === 0 || v === '' || (Array.isArray(v) && !v.length));

/** Checks a rule written in admin; returns the error text or null. */
export function ruleError(src: string | null | undefined): string | null {
  try { evalRule(src, {}); return null; } catch (e) { return (e as Error).message; }
}
