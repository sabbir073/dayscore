/** Parses the compact activity packs into ActivityRow objects (Phase 2 PRD Part 17.2, M13 minimums). */
import { L, l } from '../../../common';
import type { ActivityRow } from '../activities';
import { EVERYDAY } from './everyday';
import { FACE_KIDS } from './face-kids';
import { FAITH } from './faith';
import { GENTLE } from './gentle';
import { LEGS_CORE } from './legs-core';
import { UPPER_CARDIO } from './upper-cardio';

const WHO = { name: 'WHO guidelines on physical activity and sedentary behaviour (2020)', url: 'https://www.who.int/publications/i/item/9789240015128' };
const SAFE = l('Stop if you feel chest pain, dizziness or sharp pain.', 'বুকে ব্যথা, মাথা ঘোরা বা তীব্র ব্যথা হলে থামুন।');
const TOKENS: Record<string, string[]> = {
  H: ['HEART_DISEASE', 'HEART_FAILURE', 'PREGNANCY', 'POST_SURGERY', 'STROKE_HISTORY'], J: ['ARTHRITIS', 'DISABILITY_MOBILITY'], B: ['BACK_PAIN'],
};
const pair = (s: string): L => { const [en, bn] = s.split('~'); return l(en.trim(), (bn ?? en).trim()); };
const steps = (s: string) => s.split(';').filter(Boolean).map((x) => ({ text: pair(x) }));
function dose(d: string) {
  const v = Number(d.slice(1));
  return d[0] === 'r' ? { reps: v } : d[0] === 'c' ? { count: v } : { sec: v };
}
const lines = (b: string) => b.trim().split('\n').filter((x) => x && !x.startsWith('//'));

function ex(line: string): ActivityRow {
  const [slug, kind, areas, diff, d, en, bn, st, benefit, cue, contra, met, equip] = line.split('|');
  return {
    slug, kind, name: l(en, bn), steps: steps(st), formCue: pair(cue), benefits: [pair(benefit)],
    safetyNote: kind === 'EXERCISE' || kind === 'KIDS' ? SAFE : null,
    contraindications: [...new Set((contra ?? '').split(',').filter(Boolean).flatMap((t) => TOKENS[t] ?? [t]))],
    bodyAreas: areas.split(',').filter(Boolean), equipment: (equip ?? '').split(',').filter(Boolean), difficulty: +diff, dose: dose(d), met: +met || null,
    ...(kind === 'KIDS' ? { minAge: 4 } : {}), sources: kind === 'EXERCISE' ? [WHO] : [],
  };
}
function faith(line: string): ActivityRow {
  const [slug, religion, en, bn, st, benefit, ref, d, original, translit] = line.split('|');
  return {
    slug, kind: religion === 'NONE' ? 'BREATHING' : 'PRAYER', name: l(en, bn), steps: steps(st), formCue: null, benefits: [pair(benefit)], safetyNote: null,
    contraindications: [], bodyAreas: [], equipment: [], difficulty: 1, dose: dose(d), met: 1.3,
    ...(original ? { original } : {}), ...(translit ? { translit } : {}), sources: [{ name: ref, url: '' }],
  };
}
export const moreActivities: ActivityRow[] = [
  ...[LEGS_CORE, UPPER_CARDIO, GENTLE, EVERYDAY, FACE_KIDS].flatMap(lines).map(ex),
  ...lines(FAITH).map(faith),
];
/** Religion of each new faith row, for the routine builder. */
export const faithReligion: Record<string, string> = Object.fromEntries(lines(FAITH).map((x) => [x.split('|')[0], x.split('|')[1]]));
