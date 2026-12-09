import { Injectable } from '@nestjs/common';
import { addDays, dstr, toDate } from './common';
import { CycleEntry, CyclePrefs, DEFAULT_PREFS, Period, cleanPrefs, isPeriodDay, periods, phaseOn } from './cycle-engine';
import { Db } from './db';
import { Features } from './features';
import { dec } from './sealed';

/** Reads a person's cycle state for the day list, the guided player and the coach (never for admin or circles). */
type Loaded = { on: boolean; prefs: CyclePrefs; entries: CycleEntry[]; ps: Period[]; s: any };

@Injectable()
export class Cycle {
  constructor(private db: Db, private features: Features) {}

  async load(uid: string, today: string): Promise<Loaded> {
    const s = await this.db.cycleSettings.findUnique({ where: { userId: uid } });
    if (!s?.enabled) return { on: false, prefs: DEFAULT_PREFS, entries: [], ps: [], s };
    const prefs = cleanPrefs(JSON.parse(dec(s.dataEnc) || '{}'));
    const rows = await this.db.cycleLog.findMany({ where: { userId: uid, date: { gte: toDate(addDays(today, -400)) } }, orderBy: { date: 'asc' } });
    const entries = rows.map((r) => ({ ...(JSON.parse(dec(r.dataEnc) || '{}') as object), date: dstr(r.date) }) as CycleEntry);
    return { on: true, prefs, entries, ps: periods(entries, prefs, addDays(today, 60)), s };
  }

  /** What the rest of the app needs for one date: is it a period day, and what should pause or soften. */
  async dayState(uid: string, date: string, today = date) {
    if (!(await this.features.isOn(uid, 'health.cycle'))) return null;
    const c = await this.load(uid, today);
    if (!c.on) return null;
    const period = date <= today && isPeriodDay(c.ps.filter((p) => p.start <= today), date);
    const faithOn = await this.features.isOn(uid, 'health.cycle.faith');
    return {
      period, phase: phaseOn(c.ps, c.prefs, date).phase,
      plans: c.s.plans && (await this.features.isOn(uid, 'health.cycle.plans')),
      pauseFaith: period && faithOn && c.s.faithPause === 'ON',
      pauseOther: period && faithOn && c.s.otherPause,
      askFaith: period && faithOn && c.s.faithPause === 'ASK',
    };
  }

  /** Period days in a range with faith pause on: those days never break the streak. */
  async pausedDays(uid: string, from: string, to: string): Promise<Set<string>> {
    const out = new Set<string>();
    if (!(await this.features.isOn(uid, 'health.cycle.faith'))) return out;
    const c = await this.load(uid, to);
    if (!c.on || c.s.faithPause !== 'ON') return out;
    for (let d = from; d <= to; d = addDays(d, 1)) if (isPeriodDay(c.ps, d)) out.add(d);
    return out;
  }

}

