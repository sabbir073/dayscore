/**
 * Faith switch (owner 2026-12-16): when a person changes faith, every plan item and program of the old faith is hidden
 * at once. Nothing is deleted: switching back brings them back. The person then adds what they want for the new faith
 * from the plan builder, which only offers items of their current faith.
 */

/** Islamic words in a task title, for tasks made before tasks remembered their faith. */
const ISLAM_WORDS = /\b(fajr|dhuhr|zuhr|asr|maghrib|isha|tahajjud|qur'?an|qur’an|surah|salah|salat|namaz|dhikr|adhkar|zikr|hifz|tasbih|taraweeh|tarawih|ramadan|iftar|sehri|suhoor|qada|jumu'?ah|witr|duha)\b|নামাজ|নামায|কুরআন|কোরআন|জিকির|যিকির|হিফজ|রোজা|ফজর|যোহর|জোহর|আসর|মাগরিব|এশা|ইশা|তাহাজ্জুদ|তাসবিহ|তারাবি/i;

export type TaskFacts = {
  category: string; title: unknown; catalogId?: string | null; source?: string | null; anchor?: string | null; hifzId?: string | null;
  /** Faith of the template, reading plan, guided routine or program the task came from, when known. */
  fromRow?: string | null;
};

/** The faith a task belongs to, or null when it is not a faith task. [previous] is used for faith tasks with no other clue. */
export function taskFaith(t: TaskFacts, previous: string | null): string | null {
  if (t.fromRow && !['ALL', 'GENERAL'].includes(t.fromRow)) return t.fromRow;
  const cat = t.catalogId ?? '';
  if (t.hifzId || t.anchor === 'PRAYER' || (t.source ?? '').startsWith('prayer:') || ['quran', 'hifz'].includes(t.source ?? '')
    || /^(quran-page|hifz|adhkar-|qada)/.test(cat)) return 'ISLAM';
  const title = t.title && typeof t.title === 'object' ? Object.values(t.title as Record<string, unknown>).join(' ') : String(t.title ?? '');
  if (ISLAM_WORDS.test(title)) return 'ISLAM';
  if (t.category === 'FAITH') return previous && !['NONE', 'SECULAR'].includes(previous) ? previous : null;
  return null;
}

/** What to do with one task when the person now follows [now]. */
export function faithAction(t: { faith: string | null; active: boolean; faithOff: boolean }, now: string | null): 'HIDE' | 'SHOW' | null {
  if (!t.faith) return t.faithOff ? 'SHOW' : null;
  if (t.faith !== now && t.active) return 'HIDE';
  if (t.faith === now && t.faithOff) return 'SHOW';
  return null;
}

/** Faith of a program: its own column, else Qur'an programs are Islamic, else a faith program belongs to [previous]. */
export function programFaith(p: { religionCode?: string | null; slug: string; category: string }, previous: string | null): string | null {
  if (p.religionCode) return p.religionCode;
  if (/^quran/.test(p.slug)) return 'ISLAM';
  if (p.category === 'FAITH') return previous && !['NONE', 'SECULAR'].includes(previous) ? previous : null;
  return null;
}

/** Tags, hides and brings back the person's tasks and programs after a faith change. Returns the counts. */
export async function applyFaith(db: any, uid: string, previous: string | null, now: string | null) {
  const tasks = await db.userTask.findMany({ where: { userId: uid, OR: [{ active: true }, { faithOff: true }] } });
  const ids = (k: string) => [...new Set(tasks.map((x: any) => x[k]).filter(Boolean))] as string[];
  const readIds = tasks.map((x: any) => /^readplan:(.+)$/.exec(x.catalogId ?? '')?.[1]).filter(Boolean) as string[];
  const [tpls, plans, routines, ens] = await Promise.all([
    db.taskTemplate.findMany({ where: { id: { in: ids('templateId') } }, select: { id: true, religionCode: true } }),
    db.readingPlan.findMany({ where: { id: { in: readIds } }, select: { id: true, religionCode: true } }),
    db.guidedRoutine.findMany({ where: { id: { in: ids('routineId') } }, select: { id: true, religionCode: true } }).catch(() => []),
    db.programEnrollment.findMany({ where: { userId: uid, status: { in: ['ACTIVE', 'PAUSED', 'FAITH_OFF'] } } }),
  ]);
  const progs = new Map<string, any>((await db.program.findMany({ where: { id: { in: ens.map((e: any) => e.programId) } }, select: { id: true, religionCode: true, slug: true, category: true } })).map((p: any) => [p.id, p]));
  const enFaith = new Map<string, string | null>(ens.map((e: any) => [e.id, progs.get(e.programId) ? programFaith(progs.get(e.programId), previous) : null]));
  const rel = (rows: any[]) => new Map<string, string | null>(rows.map((r) => [r.id, r.religionCode ?? null]));
  const tplR = rel(tpls), planR = rel(plans), routR = rel(routines);

  let hidden = 0, shown = 0;
  for (const t of tasks) {
    const read = /^readplan:(.+)$/.exec(t.catalogId ?? '')?.[1];
    const fromRow = (t.templateId && tplR.get(t.templateId)) || (read && planR.get(read)) || (t.routineId && routR.get(t.routineId)) || (t.enrollmentId && enFaith.get(t.enrollmentId)) || null;
    const faith = t.faith ?? taskFaith({ ...t, fromRow }, previous);
    const act = faithAction({ faith, active: t.active, faithOff: t.faithOff }, now);
    const data: Record<string, unknown> = {};
    if (faith !== t.faith) data.faith = faith;
    if (act === 'HIDE') Object.assign(data, { active: false, faithOff: true }), hidden++;
    if (act === 'SHOW') Object.assign(data, { active: true, faithOff: false }), shown++;
    if (Object.keys(data).length) await db.userTask.update({ where: { id: t.id }, data });
  }
  let programsHidden = 0, programsShown = 0;
  for (const e of ens) {
    const f = enFaith.get(e.id);
    if (f && f !== now && e.status !== 'FAITH_OFF') {
      await db.programEnrollment.update({ where: { id: e.id }, data: { status: 'FAITH_OFF', answers: { ...((e.answers as object) ?? {}), statusBeforeFaith: e.status } } });
      programsHidden++;
    } else if (e.status === 'FAITH_OFF' && (!f || f === now)) {
      await db.programEnrollment.update({ where: { id: e.id }, data: { status: (e.answers as any)?.statusBeforeFaith ?? 'ACTIVE' } });
      programsShown++;
    }
  }
  return { hidden, shown, programsHidden, programsShown };
}
