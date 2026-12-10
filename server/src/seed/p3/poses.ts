/**
 * Pose animations (Phase 3 Part 9.3). Each exercise's demo is a list of keyframes of joint angles for one 2D skeleton,
 * rendered by the app's in-house painter. Authored here from movement archetypes, then editable per item in admin.
 *
 * Angles in degrees. Side view faces right (+x forward):
 *  tor = torso (hip->neck) from vertical up, + leans forward; hd = head tilt.
 *  la/ra = upper arm from straight down, + rotates forward/up (90 = forward, 180 = overhead); le/re = elbow bend added to it.
 *  lh/rh = thigh from straight down, + forward (knee lift); lk/rk = knee bend (shin = thigh - knee).
 * Front view uses the same numbers, with + meaning outward for limbs and torso lean to the side.
 * The painter grounds each frame so the lowest point touches the floor; `lift` raises it (jumps), `x` shifts it (side steps).
 */
import { l } from '../../common';

export type Pose = { x?: number; lift?: number; sh?: number; tor: number; hd: number; la: number; le: number; ra: number; re: number; lh: number; lk: number; rh: number; rk: number };
export type Frame = { t: number; p: Pose; cue?: { en: string; bn: string }; hl?: string };
export type Anim = { v: 'side' | 'front'; ms: number; frames: Frame[]; props?: { type: string; anchor: string }[]; hold?: boolean; character?: string };

const STAND: Pose = { tor: 0, hd: 0, la: 4, le: 6, ra: -4, re: 6, lh: 0, lk: 2, rh: 0, rk: 2 };
const P = (o: Partial<Pose> = {}): Pose => ({ ...STAND, ...o });
const loop = (a: Pose, b: Pose, ms: number, hl: string, cue?: [string, string], v: 'side' | 'front' = 'side', extra: Partial<Anim> = {}): Anim =>
  ({ v, ms, frames: [{ t: 0, p: a, hl }, { t: 0.5, p: b, hl, cue: cue ? l(cue[0], cue[1]) : undefined }, { t: 1, p: a, hl }], ...extra });
const seq = (poses: Pose[], ms: number, hl: string, cues: ([string, string] | undefined)[] = [], v: 'side' | 'front' = 'side', extra: Partial<Anim> = {}): Anim =>
  ({ v, ms, frames: [...poses, poses[0]].map((p, i, a) => ({ t: Math.round((i / (a.length - 1)) * 1000) / 1000, p, hl, cue: cues[i] ? l(cues[i]![0], cues[i]![1]) : undefined })), ...extra });
const hold = (p: Pose, hl: string, cue: [string, string], v: 'side' | 'front' = 'side', extra: Partial<Anim> = {}): Anim =>
  ({ v, ms: 3000, hold: true, frames: [{ t: 0, p, hl }, { t: 0.5, p: { ...p, sh: (p.sh ?? 0) + 0.006 }, hl, cue: l(cue[0], cue[1]) }, { t: 1, p, hl }], ...extra });
const mirror = (p: Pose): Pose => ({ ...p, la: p.ra, le: p.re, ra: p.la, re: p.le, lh: p.rh, lk: p.rk, rh: p.lh, rk: p.lk });
const alt = (a: Pose, ms: number, hl: string, cue?: [string, string], v: 'side' | 'front' = 'side', extra: Partial<Anim> = {}): Anim =>
  seq([a, P({ ...a, lh: a.rh, lk: a.rk, rh: a.lh, rk: a.lk, la: a.ra, le: a.re, ra: a.la, re: a.le })], ms, hl, [cue], v, extra);

// ---- base positions ----
const PLANK = P({ tor: 80, la: 0, le: 0, ra: 0, re: 0, lh: -80, lk: 0, rh: -80, rk: 0, hd: -5 });
const PLANK_LOW = P({ tor: 86, la: -62, le: 62, ra: -62, re: 62, lh: -86, lk: 0, rh: -86, rk: 0, hd: -5 });
const FOREARM_PLANK = P({ tor: 84, la: 0, le: 90, ra: 0, re: 90, lh: -84, lk: 0, rh: -84, rk: 0, hd: -5 });
const KNEE_PLANK_TOP = P({ tor: 62, la: 0, le: 0, ra: 0, re: 0, lh: -50, lk: 40, rh: -50, rk: 40 });
const KNEE_PLANK_LOW = P({ tor: 78, la: -55, le: 55, ra: -55, re: 55, lh: -70, lk: 20, rh: -70, rk: 20 });
const QUAD = P({ tor: 90, la: 0, le: 0, ra: 0, re: 0, lh: 0, lk: 90, rh: 0, rk: 90, hd: -10 });
const BACK = P({ tor: -90, la: 90, le: 0, ra: 90, re: 0, lh: 135, lk: 115, rh: 135, rk: 115 }); // lying on the back, knees bent
const BACK_FLAT = P({ tor: -90, la: 90, le: 0, ra: 90, re: 0, lh: 90, lk: 0, rh: 90, rk: 0 });
const PRONE = P({ tor: 90, la: 90, le: 0, ra: 90, re: 0, lh: -90, lk: 0, rh: -90, rk: 0, hd: -8 });
const SEAT = P({ tor: 0, la: 6, le: 30, ra: -6, re: 30, lh: 90, lk: 90, rh: 90, rk: 90 }); // on a chair
const SQUAT = P({ tor: 38, la: 85, le: 0, ra: 85, re: 0, lh: 88, lk: 105, rh: 88, rk: 105, hd: -10 });
const HALF_SQUAT = P({ tor: 22, la: 60, le: 20, ra: 60, re: 20, lh: 50, lk: 60, rh: 50, rk: 60 });
const DEEP_SQUAT = P({ tor: 30, la: 40, le: 60, ra: 40, re: 60, lh: 105, lk: 150, rh: 105, rk: 150 });
const LUNGE = P({ tor: 4, la: 6, le: 20, ra: -6, re: 20, lh: 85, lk: 90, rh: -25, rk: 95 });
const GUARD = P({ la: 40, le: 120, ra: 30, re: 125 });
const STAND_F = P({ la: 8, le: 0, ra: 8, re: 0, lh: 4, lk: 0, rh: 4, rk: 0 }); // front view (+ = outward)
const DOG = P({ tor: 135, la: 140, le: 0, ra: 140, re: 0, lh: -48, lk: 0, rh: -48, rk: 0, hd: 10 });
const chair = [{ type: 'chair', anchor: 'hip' }];

// ---- archetypes ----
const A: Record<string, (o?: any) => Anim> = {
  squat: (o = {}) => loop(STAND, P({ ...SQUAT, ...(o.deep ? { lh: 100, lk: 125, tor: 42 } : {}), ...(o.arms === 'up' ? { la: 170, ra: 170 } : {}) }), o.ms ?? 2400, o.hl ?? 'legs', ['Back straight, knees over toes', 'পিঠ সোজা, হাঁটু আঙুলের দিকে'], 'side', o.extra),
  squatJump: (o = {}) => seq([STAND, SQUAT, P({ la: 170, ra: 170, lift: o.high ?? 0.12, lk: 10, rk: 10 }), STAND], o.ms ?? 1800, 'legs', [undefined, ['Soft knees on landing', 'নামার সময় হাঁটু নরম রাখুন']]),
  sumo: (o = {}) => loop(P({ ...STAND_F, lh: 28, rh: 28, la: 20, ra: 20, le: 90, re: 90 }), P({ ...STAND_F, lh: 62, lk: 62, rh: 62, rk: 62, la: 20, ra: 20, le: 90, re: 90, tor: 0 }), o.ms ?? 2400, 'legs', ['Knees push outward', 'হাঁটু বাইরের দিকে'], 'front'),
  lunge: (o = {}) => loop(STAND, LUNGE, o.ms ?? 2600, 'legs', ['Front knee stays behind the toes', 'সামনের হাঁটু আঙুলের বাইরে যাবে না']),
  splitSquat: () => loop(P({ lh: 30, lk: 4, rh: -20, rk: 4 }), LUNGE, 2400, 'legs', ['Go straight down', 'সোজা নিচে নামুন']),
  jumpLunge: () => seq([LUNGE, P({ lift: 0.1, lh: 20, lk: 20, rh: -10, rk: 30, la: 60, ra: -30 }), mirror(LUNGE), P({ lift: 0.1, rh: 20, rk: 20, lh: -10, lk: 30, ra: 60, la: -30 })], 1600, 'legs', [['Land softly', 'আলতো করে নামুন']]),
  sideLunge: () => loop(STAND_F, P({ ...STAND_F, lh: 40, lk: 0, rh: 30, rk: 70, tor: -10, la: 50, ra: 50, le: 60, re: 60, x: 0.08 }), 2600, 'legs', ['Sit back into one hip', 'এক পাশের নিতম্বে বসুন'], 'front'),
  curtsy: () => loop(STAND_F, P({ ...STAND_F, lh: 10, lk: 70, rh: -25, rk: 60, la: 30, ra: 30, le: 70, re: 70 }), 2600, 'glutes', ['Back leg crosses behind', 'পেছনের পা আড়াআড়ি পেছনে'], 'front'),
  pushup: (o = {}) => {
    const base = o.base ?? 'floor';
    if (base === 'wall') return loop(P({ tor: 22, la: 92, le: 0, ra: 92, re: 0, lh: -22, lk: 0, rh: -22, rk: 0 }), P({ tor: 30, la: 50, le: 80, ra: 50, re: 80, lh: -30, lk: 0, rh: -30, rk: 0 }), 2400, 'chest', ['Body in one straight line', 'শরীর এক সরলরেখায়'], 'side', { props: [{ type: 'wall', anchor: 'hands' }] });
    if (base === 'incline') return loop(P({ tor: 52, la: 38, le: 0, ra: 38, re: 0, lh: -52, lk: 0, rh: -52, rk: 0 }), P({ tor: 62, la: -20, le: 80, ra: -20, re: 80, lh: -62, lk: 0, rh: -62, rk: 0 }), 2400, 'chest', ['Chest to the edge', 'বুক কিনারার দিকে'], 'side', { props: [{ type: o.prop ?? 'table', anchor: 'hands' }] });
    if (base === 'knee') return loop(KNEE_PLANK_TOP, KNEE_PLANK_LOW, 2400, 'chest', ['Hips in line with knees and head', 'মাথা থেকে হাঁটু এক লাইনে']);
    if (base === 'decline') return loop(P({ ...PLANK, tor: 92, lh: -78 }), P({ ...PLANK_LOW, tor: 98, lh: -84, rh: -84 }), 2600, 'chest', ['Slow on the way down', 'নামার সময় ধীরে'], 'side', { props: [{ type: 'step', anchor: 'feet' }] });
    if (base === 'pike') return loop(DOG, P({ ...DOG, tor: 150, la: 115, le: 55, ra: 115, re: 55 }), 2600, 'shoulders', ['Head goes between the hands', 'মাথা দুই হাতের মাঝে']);
    return loop(PLANK, PLANK_LOW, o.ms ?? 2200, o.hl ?? 'chest', o.cue ?? ['Body in one straight line', 'শরীর এক সরলরেখায়']);
  },
  plank: (o = {}) => hold(o.knee ? P({ ...FOREARM_PLANK, tor: 70, lh: -50, lk: 40, rh: -50, rk: 40 }) : o.high ? PLANK : FOREARM_PLANK, 'core', ['Squeeze your stomach, hips level', 'পেট শক্ত, কোমর সমান']),
  sidePlank: (o = {}) => hold(P({ tor: 68, la: 0, le: o.straight ? 0 : 90, ra: 170, re: 0, lh: o.knee ? -40 : -68, lk: o.knee ? 60 : 0, rh: o.knee ? -40 : -68, rk: o.knee ? 60 : 0 }), 'core', ['Hips up, body straight', 'কোমর উঁচু, শরীর সোজা']),
  plankMove: (o = {}) => {
    if (o.kind === 'tap') return seq([PLANK, P({ ...PLANK, la: 150, le: 30 }), PLANK, P({ ...PLANK, ra: 150, re: 30 })], 1600, 'core', [['Keep hips still', 'কোমর স্থির রাখুন']]);
    if (o.kind === 'updown') return seq([FOREARM_PLANK, P({ ...FOREARM_PLANK, le: 0, la: 0, tor: 82 }), PLANK, P({ ...PLANK, re: 90, tor: 84 })], 2600, 'core', [['One arm at a time', 'এক হাত করে']]);
    if (o.kind === 'dip') return seq([FOREARM_PLANK, P({ ...FOREARM_PLANK, tor: 76, lh: -76 }), FOREARM_PLANK, P({ ...FOREARM_PLANK, tor: 88, lh: -88 })], 1800, 'core', [['Small hip turns', 'কোমর অল্প ঘোরান']]);
    if (o.kind === 'jack') return seq([PLANK, P({ ...PLANK, lift: 0.02, lh: -70, rh: -88 })], 900, 'core', [['Feet jump out and in', 'পা লাফিয়ে বাইরে-ভেতরে']]);
    return seq([PLANK, P({ ...PLANK, lh: 30, lk: 110 }), PLANK, P({ ...PLANK, rh: 30, rk: 110 })], o.ms ?? 900, 'core', [['Drive the knee to the chest', 'হাঁটু বুকের দিকে']]);
  },
  crunch: (o = {}) => loop(P({ ...BACK, la: o.hands === 'head' ? 200 : 90, le: o.hands === 'head' ? 120 : 0, ra: o.hands === 'head' ? 200 : 90, re: o.hands === 'head' ? 120 : 0 }), P({ ...BACK, tor: -55, la: o.hands === 'head' ? 200 : 110, le: o.hands === 'head' ? 120 : 0, ra: o.hands === 'head' ? 200 : 110, re: o.hands === 'head' ? 120 : 0, hd: 15 }), o.ms ?? 2000, 'core', ['Lift with the stomach, not the neck', 'ঘাড় নয়, পেট দিয়ে উঠুন']),
  bicycle: () => seq([P({ ...BACK_FLAT, tor: -65, la: 200, le: 120, ra: 200, re: 120, lh: 150, lk: 120, rh: 100, rk: 0 }), P({ ...BACK_FLAT, tor: -65, la: 200, le: 120, ra: 200, re: 120, rh: 150, rk: 120, lh: 100, lk: 0 })], 1400, 'core', [['Elbow to the opposite knee', 'কনুই বিপরীত হাঁটুর দিকে']]),
  twist: () => seq([P({ tor: -50, la: 100, le: 70, ra: 70, re: 70, lh: 140, lk: 110, rh: 140, rk: 110 }), P({ tor: -50, la: 70, le: 70, ra: 100, re: 70, lh: 140, lk: 110, rh: 140, rk: 110 })], 1400, 'core', [['Turn the chest, not just the arms', 'শুধু হাত নয়, বুক ঘোরান']]),
  legRaise: (o = {}) => loop(P({ ...BACK_FLAT, lh: 100, rh: 100 }), P({ ...BACK_FLAT, lh: o.reverse ? 200 : 178, lk: o.reverse ? 110 : 0, rh: o.reverse ? 200 : 178, rk: o.reverse ? 110 : 0 }), 2200, 'core', ['Lower back stays on the floor', 'কোমরের নিচ মাটিতে']),
  flutter: () => seq([P({ ...BACK_FLAT, lh: 112, rh: 96 }), P({ ...BACK_FLAT, lh: 96, rh: 112 })], 700, 'core', [['Small, quick kicks', 'ছোট, দ্রুত লাথি']]),
  deadBug: (o = {}) => seq([P({ tor: -90, la: 180, le: 0, ra: 180, re: 0, lh: 180, lk: 90, rh: 180, rk: 90 }), P({ tor: -90, la: o.armsOnly ? 270 : 180, le: 0, ra: 180, re: 0, lh: o.armsOnly ? 180 : 100, lk: o.armsOnly ? 90 : 0, rh: 180, rk: 90 })], 2400, 'core', [['Press the back into the floor', 'পিঠ মাটিতে চেপে রাখুন']]),
  hollow: () => hold(P({ tor: -72, la: 250, le: 0, ra: 250, re: 0, lh: 108, lk: 0, rh: 108, rk: 0 }), 'core', ['Lower back pressed down', 'কোমরের নিচ চেপে রাখুন']),
  tuckUp: () => loop(P({ ...BACK_FLAT, la: 250, ra: 250, lh: 100, rh: 100 }), P({ tor: -40, la: 120, le: 0, ra: 120, re: 0, lh: 170, lk: 120, rh: 170, rk: 120 }), 1800, 'core', ['Hug the knees in', 'হাঁটু বুকে টানুন']),
  toeReach: () => loop(P({ ...BACK_FLAT, la: 180, ra: 180, lh: 180, rh: 180 }), P({ ...BACK_FLAT, tor: -60, la: 190, ra: 190, lh: 180, rh: 180 }), 1800, 'core', ['Reach for the toes', 'আঙুল ছুঁতে চেষ্টা করুন']),
  heelTouch: () => seq([P({ ...BACK, tor: -70, la: 45, ra: 70 }), P({ ...BACK, tor: -70, la: 70, ra: 45 })], 1000, 'core', [['Side to side, head up', 'মাথা উঁচু, এপাশ-ওপাশ']]),
  bridge: (o = {}) => {
    const down = P({ ...BACK, la: 60, ra: 60 });
    const up = P({ tor: -112, la: 60, le: 0, ra: 60, re: 0, lh: 112, lk: 100, rh: 112, rk: 100 });
    if (o.hold) return hold(up, 'glutes', ['Squeeze the glutes', 'নিতম্ব শক্ত করুন']);
    if (o.single) return loop(P({ ...down, rh: 175, rk: 10 }), P({ ...up, rh: 150, rk: 0 }), 2400, 'glutes', ['Hips stay level', 'কোমর সমান রাখুন']);
    if (o.march) return seq([up, P({ ...up, lh: 165, lk: 120 }), up, P({ ...up, rh: 165, rk: 120 })], 2000, 'glutes', [['Hips do not drop', 'কোমর নামবে না']]);
    return loop(down, up, 2400, 'glutes', ['Push through the heels', 'গোড়ালি দিয়ে চাপ দিন']);
  },
  jacks: (o = {}) => o.step
    ? seq([STAND_F, P({ ...STAND_F, la: 160, ra: 160, lh: 28 }), STAND_F, P({ ...STAND_F, la: 160, ra: 160, rh: 28 })], 1600, 'full', [['No jumping, one foot at a time', 'লাফ নয়, এক পা করে']], 'front')
    : o.seated ? seq([P({ ...SEAT, la: 10, ra: 10, le: 0, re: 0 }), P({ ...SEAT, la: 160, ra: 160, le: 0, re: 0 })], 1000, 'arms', [['Arms up and down', 'হাত ওপরে-নিচে']], 'side', { props: chair })
      : loop(STAND_F, P({ ...STAND_F, la: 165, ra: 165, lh: 26, rh: 26, lift: o.star ? 0.1 : 0.04 }), o.star ? 1200 : 1000, 'full', o.star ? ['Spread like a star', 'তারার মতো ছড়িয়ে দিন'] : ['Land on soft knees', 'নরম হাঁটুতে নামুন'], 'front'),
  march: (o = {}) => alt(P({ la: 50, le: 70, ra: -30, re: 40, lh: o.high ? 85 : 55, lk: o.high ? 90 : 70, rh: 0, rk: 4, lift: o.lift ?? 0 }), o.ms ?? 900, 'legs', o.high ? ['Knees to hip height', 'হাঁটু কোমর পর্যন্ত'] : ['Swing the arms', 'হাত দোলান']),
  buttKick: () => alt(P({ la: 40, le: 90, ra: -20, re: 90, lh: -5, lk: 130, rh: 0, rk: 4, lift: 0.03 }), 700, 'legs', ['Heels to the seat', 'গোড়ালি নিতম্বে']),
  walk: (o = {}) => alt(P({ la: 25, le: 20, ra: -25, re: 20, lh: 22, lk: 10, rh: -18, rk: 12, lift: o.run ? 0.04 : 0, tor: o.run ? 8 : 2 }), o.run ? 800 : 1100, o.hl ?? 'legs', o.cue ?? (o.run ? ['Light steps, relaxed shoulders', 'হালকা পা, কাঁধ ঢিলা'] : ['Tall posture, swing the arms', 'সোজা হয়ে, হাত দুলিয়ে']), 'side', o.extra),
  shuffle: (o = {}) => seq([P({ ...STAND_F, ...HALF_SQUAT, lh: 30, rh: 30, lk: 40, rk: 40, x: -0.1 }), P({ ...STAND_F, lh: 30, rh: 30, lk: 40, rk: 40, x: 0.1, lift: o.lift ?? 0.02 })], o.ms ?? 900, 'legs', [['Stay low, quick feet', 'নিচু থাকুন, দ্রুত পা']], 'front'),
  skater: () => seq([P({ ...STAND_F, lh: 10, lk: 40, rh: -30, rk: 50, tor: 12, x: -0.12 }), P({ ...STAND_F, rh: 10, rk: 40, lh: -30, lk: 50, tor: -12, x: 0.12, lift: 0.04 })], 1200, 'legs', [['Leap side to side', 'এপাশ-ওপাশ লাফ']], 'front'),
  burpee: (o = {}) => seq(o.step
    ? [STAND, P({ ...DEEP_SQUAT, la: 30, le: 0, ra: 30, re: 0 }), P({ ...PLANK, lh: -40, lk: 60 }), PLANK, P({ ...DEEP_SQUAT, la: 30, le: 0, ra: 30, re: 0 })]
    : [STAND, P({ ...DEEP_SQUAT, la: 30, le: 0, ra: 30, re: 0 }), PLANK, P({ ...DEEP_SQUAT, la: 30, le: 0, ra: 30, re: 0 }), ...(o.thrust ? [] : [P({ la: 170, ra: 170, lift: 0.1, lk: 6, rk: 6 })])], o.ms ?? 3200, 'full', [undefined, ['Hands down', 'হাত মাটিতে'], ['Straight plank', 'সোজা প্ল্যাঙ্ক']]),
  inchworm: () => seq([STAND, P({ tor: 120, la: 120, le: 0, ra: 120, re: 0, lh: 0, lk: 8, rh: 0, rk: 8 }), P({ ...PLANK, tor: 60, lh: -60 }), PLANK, P({ tor: 120, la: 120, le: 0, ra: 120, re: 0, lh: 0, lk: 8, rh: 0, rk: 8 })], 4200, 'full', [undefined, ['Walk the hands out', 'হাত হেঁটে সামনে']]),
  armCircle: (o = {}) => seq([P({ ...STAND_F, la: 90, ra: 90, le: 0, re: 0 }), P({ ...STAND_F, la: 100, ra: 100, le: 0, re: 0, sh: 0.01 }), P({ ...STAND_F, la: 90, ra: 90, le: 0, re: 0 }), P({ ...STAND_F, la: 80, ra: 80, le: 0, re: 0, sh: -0.005 })], o.ms ?? 1200, 'shoulders', [['Small circles', 'ছোট বৃত্ত']], 'front'),
  punch: (o = {}) => o.kind === 'uppercut'
    ? seq([GUARD, P({ ...GUARD, la: 120, le: 80, tor: 6 }), GUARD, P({ ...GUARD, ra: 120, re: 80, tor: 6 })], 1000, 'arms', [['Drive from the legs', 'পা থেকে শক্তি']])
    : o.kind === 'overhead' ? seq([GUARD, P({ ...GUARD, la: 178, le: 0 }), GUARD, P({ ...GUARD, ra: 178, re: 0 })], 900, 'shoulders', [['Reach high', 'উঁচুতে পৌঁছান']])
      : o.kind === 'knee' ? seq([P({ la: 160, le: 40, ra: 160, re: 40 }), P({ la: 100, le: 60, ra: 100, re: 60, lh: 95, lk: 100 }), P({ la: 160, le: 40, ra: 160, re: 40 }), P({ la: 100, le: 60, ra: 100, re: 60, rh: 95, rk: 100 })], 1200, 'core', [['Pull the arms down to the knee', 'হাত টেনে হাঁটুর দিকে']])
        : seq([GUARD, P({ ...GUARD, la: 90, le: 0, tor: 6 }), GUARD, P({ ...GUARD, ra: 90, re: 0, tor: 6 })], o.ms ?? 900, 'arms', [['Guard up, punch straight', 'গার্ড ওপরে, সোজা ঘুষি']], 'side', o.seated ? { props: chair } : {}),
  curl: () => loop(P({ la: 2, le: 4, ra: -2, re: 4 }), P({ la: 6, le: 140, ra: 2, re: 140 }), 2200, 'arms', ['Elbows stay at your sides', 'কনুই শরীরের পাশে']),
  press: (o = {}) => loop(P({ ...(o.seated ? SEAT : STAND), la: 100, le: 80, ra: 100, re: 80 }), P({ ...(o.seated ? SEAT : STAND), la: 176, le: 0, ra: 176, re: 0 }), 2200, 'shoulders', ['Press straight up', 'সোজা ওপরে চাপ দিন'], 'side', o.seated ? { props: chair } : {}),
  frontRaise: () => loop(P({ la: 0, le: 0, ra: 0, re: 0 }), P({ la: 90, le: 0, ra: 90, re: 0 }), 2200, 'shoulders', ['Up to shoulder height', 'কাঁধ পর্যন্ত']),
  lateralRaise: (o = {}) => loop(P({ ...STAND_F, la: 8, ra: 8, le: 4, re: 4 }), P({ ...STAND_F, la: 88, ra: 88, le: 8, re: 8 }), o.ms ?? 2200, o.hl ?? 'shoulders', o.cue ?? ['Lead with the elbows', 'কনুই আগে তুলুন'], 'front'),
  row: (o = {}) => loop(P({ tor: 58, la: 0, le: 0, ra: 0, re: 0, lh: 16, lk: 26, rh: 16, rk: 26 }), P({ tor: 58, la: -55, le: 95, ra: -55, re: 95, lh: 16, lk: 26, rh: 16, rk: 26 }), o.ms ?? 2200, 'back', ['Squeeze the shoulder blades', 'কাঁধের হাড় চেপে ধরুন']),
  reverseFly: () => loop(P({ ...STAND_F, tor: 0, la: 10, ra: 10, le: 10, re: 10 }), P({ ...STAND_F, la: 85, ra: 85, le: 10, re: 10 }), 2200, 'back', ['Bent forward, arms open wide', 'সামনে ঝুঁকে, হাত চওড়া করে'], 'front'),
  chest: () => hold(P({ la: 70, le: 110, ra: 70, re: 110 }), 'chest', ['Press palms hard together', 'দুই তালু জোরে চাপুন']),
  dip: () => loop(P({ tor: 4, la: -20, le: 0, ra: -20, re: 0, lh: 85, lk: 85, rh: 85, rk: 85 }), P({ tor: 4, la: -70, le: 85, ra: -70, re: 85, lh: 85, lk: 85, rh: 85, rk: 85 }), 2200, 'arms', ['Elbows point back', 'কনুই পেছনের দিকে'], 'side', { props: [{ type: 'chair', anchor: 'hands-back' }] }),
  calfRaise: (o = {}) => loop(o.single ? P({ rh: 30, rk: 80 }) : STAND, P({ ...(o.single ? P({ rh: 30, rk: 80 }) : STAND), lift: 0.05 }), o.ms ?? 1800, 'calves', ['Rise high, lower slowly', 'উঁচুতে উঠুন, ধীরে নামুন'], 'side', o.seated ? { props: chair } : {}),
  quadKick: (o = {}) => loop(QUAD, o.kind === 'birddog' ? P({ ...QUAD, la: 90, rh: -90, rk: 0 }) : o.kind === 'hydrant' ? P({ ...QUAD, rh: -20, rk: 90, sh: 0.02 }) : P({ ...QUAD, rh: -70, rk: 90 }), 2200, o.kind === 'birddog' ? 'core' : 'glutes', o.kind === 'birddog' ? ['Opposite arm and leg, back flat', 'বিপরীত হাত-পা, পিঠ সমান'] : ['Hips stay square', 'কোমর সমান রাখুন'], 'side', o.extra),
  birdDogHold: () => hold(P({ ...QUAD, la: 90, rh: -90, rk: 0 }), 'core', ['Reach long both ways', 'দুই দিকে লম্বা হোন']),
  catCamel: (o = {}) => loop(P({ ...QUAD, tor: 82, hd: 18 }), P({ ...QUAD, tor: 98, hd: -25 }), 3000, 'back', ['Round up, then let the belly drop', 'পিঠ গোল, তারপর পেট নিচে'], 'side', o.standing ? { frames: [{ t: 0, p: P({ tor: 40, la: 40, ra: 40, lh: 20, lk: 30, rh: 20, rk: 30, hd: 15 }), hl: 'back' }, { t: 0.5, p: P({ tor: 48, la: 40, ra: 40, lh: 20, lk: 30, rh: 20, rk: 30, hd: -20 }), hl: 'back', cue: l('Round and arch the back', 'পিঠ গোল ও বাঁকা') }, { t: 1, p: P({ tor: 40, la: 40, ra: 40, lh: 20, lk: 30, rh: 20, rk: 30, hd: 15 }), hl: 'back' }] } : {}),
  thread: () => loop(QUAD, P({ ...QUAD, tor: 96, ra: -30, re: 0, hd: -20 }), 3000, 'back', ['Slide the arm under, look back', 'হাত নিচ দিয়ে, পেছনে তাকান']),
  superman: (o = {}) => o.swim
    ? seq([P({ ...PRONE, tor: 80, lh: -80, la: 110, ra: 70 }), P({ ...PRONE, tor: 80, lh: -80, la: 70, ra: 110 })], 900, 'back', [['Arms and legs flutter', 'হাত-পা দোলান']])
    : loop(PRONE, P({ ...PRONE, tor: 76, la: o.y ? 125 : 105, ra: o.y ? 125 : 105, lh: o.y ? -90 : -76, rh: o.y ? -90 : -76 }), 2400, 'back', ['Lift chest and legs together', 'বুক ও পা একসাথে তুলুন']),
  cobra: () => hold(P({ tor: 50, la: 2, le: 30, ra: 2, re: 30, lh: -90, lk: 0, rh: -90, rk: 0, hd: 10 }), 'back', ['Shoulders away from the ears', 'কাঁধ কান থেকে দূরে']),
  dog: () => hold(DOG, 'full', ['Push the hips up and back', 'কোমর ওপরে ও পেছনে']),
  sunSalute: () => seq([STAND, P({ la: 178, ra: 178, le: 0, re: 0, tor: -8 }), P({ tor: 130, la: 130, le: 0, ra: 130, re: 0, lk: 10, rk: 10 }), PLANK, P({ tor: 50, la: 2, le: 30, ra: 2, re: 30, lh: -90, rh: -90 }), DOG], 9000, 'full', [undefined, ['Breathe in, reach up', 'শ্বাস নিন, ওপরে']], 'side'),
  warrior: () => hold(P({ tor: 0, la: 90, le: 0, ra: -90, re: 0, lh: 60, lk: 70, rh: -35, rk: 0 }), 'legs', ['Front knee over the ankle', 'সামনের হাঁটু গোড়ালির ওপরে']),
  tree: () => hold(P({ ...STAND_F, la: 170, ra: 170, le: 10, re: 10, rh: 55, rk: 130 }), 'legs', ['Eyes on one point', 'এক বিন্দুতে চোখ'], 'front'),
  chairPose: () => hold(P({ ...HALF_SQUAT, la: 165, ra: 165, le: 0, re: 0 }), 'legs', ['Sit back as if on a chair', 'চেয়ারে বসার মতো পেছনে']),
  balance: (o = {}) => hold(P({ rh: 80, rk: 90, la: o.kids ? 90 : 20, ra: o.kids ? 90 : 20, le: 0, re: 0 }), 'legs', ['Stand tall, hold on if needed', 'সোজা দাঁড়ান, দরকারে কিছু ধরুন'], 'side', o.chair ? { props: [{ type: 'chair', anchor: 'front' }] } : {}),
  squatHold: (o = {}) => hold(o.deep ? DEEP_SQUAT : o.wall ? P({ tor: 0, la: 10, ra: 10, lh: 88, lk: 88, rh: 88, rk: 88 }) : o.high ? P({ tor: 0, la: 10, ra: 10, lh: 45, lk: 45, rh: 45, rk: 45 }) : SQUAT, 'legs', o.deep ? ['Heels down, chest up', 'গোড়ালি নিচে, বুক উঁচু'] : ['Thighs level, back flat', 'উরু সমান, পিঠ সোজা'], 'side', o.wall || o.high ? { props: [{ type: 'wall', anchor: 'back' }] } : {}),
  pulse: () => loop(SQUAT, P({ ...SQUAT, lh: 75, lk: 90, rh: 75, rk: 90 }), 700, 'legs', ['Small pulses at the bottom', 'নিচে ছোট ছোট ওঠা-নামা']),
  goodMorning: () => loop(P({ la: 160, le: 140, ra: 160, re: 140 }), P({ tor: 70, la: 230, le: 140, ra: 230, re: 140, lk: 14, rk: 14 }), 2600, 'back', ['Hinge at the hips, back flat', 'কোমর থেকে ঝুঁকুন, পিঠ সোজা']),
  sideBend: (o = {}) => seq([P({ ...(o.seated ? SEAT : STAND_F), la: 170, ra: 10 }), P({ ...(o.seated ? SEAT : STAND_F), tor: -18, la: 170, ra: 10 }), P({ ...(o.seated ? SEAT : STAND_F), ra: 170, la: 10 }), P({ ...(o.seated ? SEAT : STAND_F), tor: 18, ra: 170, la: 10 })], 3200, 'core', [['Long side, no twist', 'পাশ লম্বা, মোচড় নয়']], 'front', o.seated ? { props: chair } : {}),
  torsoTwist: (o = {}) => seq([P({ ...(o.seated ? SEAT : STAND), la: 90, le: 90, ra: 70, re: 90 }), P({ ...(o.seated ? SEAT : STAND), la: 70, le: 90, ra: 90, re: 90 })], o.ms ?? 1600, 'core', [['Turn gently from the waist', 'কোমর থেকে আলতো ঘোরান']], 'side', o.seated ? { props: chair } : {}),
  hipCircle: () => seq([P({ ...STAND_F, la: 40, le: 100, ra: 40, re: 100, x: -0.03 }), P({ ...STAND_F, la: 40, le: 100, ra: 40, re: 100, tor: 6 }), P({ ...STAND_F, la: 40, le: 100, ra: 40, re: 100, x: 0.03 }), P({ ...STAND_F, la: 40, le: 100, ra: 40, re: 100, tor: -6 })], 2400, 'hips', [['Slow, wide circles', 'ধীরে বড় বৃত্ত']], 'front'),
  neck: (o = {}) => seq([P({ hd: 0 }), P({ hd: o.tuck ? -12 : 20 }), P({ hd: 0 }), P({ hd: o.tuck ? -12 : -20 })], o.tuck ? 2000 : 3200, 'neck', [[o.tuck ? 'Pull the chin straight back' : 'Slow and gentle', o.tuck ? 'থুতনি সোজা পেছনে টানুন' : 'ধীরে ও আলতো']], 'side'),
  shrug: () => loop(P({}), P({ sh: 0.035 }), 1800, 'shoulders', ['Shoulders up to the ears, then down', 'কাঁধ কান পর্যন্ত, তারপর নিচে']),
  legSwing: () => seq([P({ la: 20, ra: 40, rh: -30, rk: 4 }), P({ la: 20, ra: -10, rh: 60, rk: 4 })], 1200, 'hips', [['Hold on, swing loosely', 'ধরে থাকুন, আলগা দোলান']]),
  stepUp: (o = {}) => seq([STAND, P({ lh: 80, lk: 85, la: -20, ra: 30 }), P({ lift: 0.16, lh: 0, lk: 2, rh: 0, rk: 4, la: 10, ra: -10 }), P({ lift: 0.16, rh: -20, rk: 40 })], o.ms ?? 2400, 'legs', [undefined, ['Whole foot on the step', 'পুরো পা ধাপে']], 'side', { props: [{ type: 'step', anchor: 'front' }] }),
  seated: (o = {}) => {
    const s = SEAT;
    const m: Record<string, [Pose, Pose, string, [string, string]]> = {
      march: [s, P({ ...s, lh: 115, lk: 105 }), 'legs', ['Lift one knee at a time', 'এক হাঁটু করে তুলুন']],
      knee: [s, P({ ...s, lh: 120, lk: 110, rh: 120, rk: 110, tor: -12 }), 'core', ['Lean back a little, knees up', 'একটু পেছনে হেলে হাঁটু তুলুন']],
      extend: [s, P({ ...s, lk: 4 }), 'legs', ['Straighten, hold one second', 'সোজা করুন, এক সেকেন্ড রাখুন']],
      toe: [s, P({ ...s, lk: 40, lh: 95 }), 'legs', ['Tap the toes forward', 'আঙুল সামনে ছোঁয়ান']],
      heel: [s, P({ ...s, lift: 0.03 }), 'calves', ['Lift the heels high', 'গোড়ালি উঁচুতে তুলুন']],
      arm: [s, P({ ...s, la: 170, le: 0, ra: 170, re: 0 }), 'arms', ['Reach up slowly', 'ধীরে ওপরে']],
      sitStand: [s, STAND, 'legs', ['Stand up without using the hands', 'হাত ছাড়া উঠে দাঁড়ান']],
    };
    const [a, b, hl, cue] = m[o.kind ?? 'march'];
    return o.kind === 'sitStand' ? loop(a, b, o.ms ?? 3000, hl, cue, 'side', { props: chair }) : (o.kind === 'march' ? alt(b, 1400, hl, cue, 'side', { props: chair }) : loop(a, b, o.ms ?? 2200, hl, cue, 'side', { props: chair }));
  },
  sideLying: (o = {}) => loop(P({ tor: -90, la: 180, le: 120, ra: 0, re: 0, lh: 90, lk: o.clam ? 60 : 0, rh: 90, rk: o.clam ? 60 : 0 }), P({ tor: -90, la: 180, le: 120, ra: 0, re: 0, lh: 90, lk: o.clam ? 60 : 0, rh: o.clam ? 100 : 65, rk: o.clam ? 60 : 0, sh: 0 }), 2200, o.inner ? 'legs' : 'hips', o.clam ? ['Feet together, open the top knee', 'পা জোড়া, ওপরের হাঁটু খুলুন'] : ['Lift slowly, no rolling back', 'ধীরে তুলুন, পেছনে গড়াবেন না'], 'front'),
  wallAngel: () => loop(P({ ...STAND_F, la: 90, le: 90, ra: 90, re: 90 }), P({ ...STAND_F, la: 165, le: 15, ra: 165, re: 15 }), 2600, 'back', ['Arms touch the wall all the way', 'পুরো সময় হাত দেয়ালে'], 'front', { props: [{ type: 'wall', anchor: 'behind' }] }),
  carry: () => alt(P({ la: 0, le: 0, ra: 0, re: 0, lh: 22, lk: 10, rh: -18, rk: 12 }), 1200, 'full', ['Tall, shoulders back', 'সোজা, কাঁধ পেছনে'], 'side', { props: [{ type: 'bag', anchor: 'hands' }] }),
  hopKid: (o = {}) => seq([P({ rh: 40, rk: 90, la: 40, ra: 40 }), P({ rh: 40, rk: 90, la: 60, ra: 60, lift: 0.08 })], 800, 'legs', [[o.cue?.[0] ?? 'Hop on one foot', o.cue?.[1] ?? 'এক পায়ে লাফ']]),
  bunny: () => seq([P({ ...HALF_SQUAT, la: 150, le: 60, ra: 150, re: 60 }), P({ la: 150, le: 60, ra: 150, re: 60, lift: 0.1, lk: 20, rk: 20 })], 900, 'legs', [['Hop like a bunny', 'খরগোশের মতো লাফ']]),
  bear: () => seq([P({ ...QUAD, lh: -10, lk: 70, rh: 20, rk: 110, sh: 0.05 }), P({ ...QUAD, rh: -10, rk: 70, lh: 20, lk: 110, sh: 0.05 })], 900, 'full', [['Walk like a bear', 'ভাল্লুকের মতো হাঁটুন']]),
  crab: () => seq([P({ tor: -60, la: -40, le: 0, ra: -40, re: 0, lh: 100, lk: 110, rh: 80, rk: 90 }), P({ tor: -60, la: -30, le: 0, ra: -50, re: 0, lh: 80, lk: 90, rh: 100, rk: 110 })], 1000, 'arms', [['Tummy up, walk like a crab', 'পেট ওপরে, কাঁকড়ার মতো']]),
  breathe: (o = {}) => loop(P({ la: 10, le: 20, ra: 10, re: 20 }), P({ la: o.arms ? 160 : 40, le: o.arms ? 10 : 60, ra: o.arms ? 160 : 40, re: o.arms ? 10 : 60, sh: 0.01 }), 5000, 'core', ['Breathe in slowly… and out', 'ধীরে শ্বাস নিন… ছাড়ুন']),
  dance: () => seq([P({ la: 150, le: 30, ra: 40, re: 80, lh: 20, lk: 20, tor: -6 }), P({ ra: 150, re: 30, la: 40, le: 80, rh: 20, rk: 20, tor: 6, lift: 0.02 })], 900, 'full', [['Move any way you like', 'যেমন খুশি নাচুন']]),
  reach: (o = {}) => seq([P({ ...STAND_F }), P({ ...STAND_F, la: 175, ra: 120, lift: o.jump ? 0.06 : 0.02 }), STAND_F, P({ ...STAND_F, ra: 175, la: 120, lift: o.jump ? 0.06 : 0.02 })], 1400, 'arms', [[o.cue?.[0] ?? 'Reach up high', o.cue?.[1] ?? 'ওপরে হাত বাড়ান']], 'front'),
  sweep: () => seq([P({ tor: 25, la: 60, le: 30, ra: 40, re: 50, lh: 20, lk: 20, rh: -10, rk: 10 }), P({ tor: 30, la: 30, le: 40, ra: 70, re: 30, lh: 20, lk: 20, rh: -10, rk: 10 })], 1400, 'full', [['Bend the knees, not the back', 'পিঠ নয়, হাঁটু ভাঁজ করুন']]),
  garden: () => seq([DEEP_SQUAT, P({ ...DEEP_SQUAT, la: 70, ra: 20 })], 2000, 'full', [['Squat down, do not round the back', 'বসে কাজ করুন, পিঠ বাঁকাবেন না']]),
  cycle: () => seq([P({ tor: 30, la: 60, le: 20, ra: 60, re: 20, lh: 60, lk: 70, rh: 100, rk: 120 }), P({ tor: 30, la: 60, le: 20, ra: 60, re: 20, rh: 60, rk: 70, lh: 100, lk: 120 })], 900, 'legs', [['Smooth circles', 'মসৃণ ঘূর্ণন']], 'side', { props: [{ type: 'bike', anchor: 'hip' }] }),
  swim: () => seq([P({ ...PRONE, tor: 88, la: 180, ra: 0, lh: -86, rh: -94 }), P({ ...PRONE, tor: 88, ra: 180, la: 0, rh: -86, lh: -94 })], 1600, 'full', [['Long strokes', 'লম্বা টান']]),
  racket: () => seq([P({ ...HALF_SQUAT, ra: 160, re: 60, la: 60 }), P({ ...HALF_SQUAT, ra: 90, re: 0, la: 30, tor: 14, lift: 0.02 })], 1100, 'arms', [['Ready stance, swing through', 'প্রস্তুত ভঙ্গি, পুরো সুইং']]),
  kick: () => seq([P({ la: 40, ra: -30 }), P({ la: -20, ra: 40, rh: 70, rk: 10 })], 1100, 'legs', [['Plant, then kick', 'এক পা রেখে লাথি']]),
  eye: () => hold(P({ hd: 8 }), 'neck', ['Look 20 feet away for 20 seconds', '২০ ফুট দূরে ২০ সেকেন্ড তাকান']),
  squeeze: (o = {}) => loop(P({ ...(o.lying ? BACK : STAND) }), P({ ...(o.lying ? BACK : STAND), sh: 0.004 }), 3000, o.hl ?? 'glutes', o.cue ?? ['Squeeze, hold, relax', 'চাপুন, ধরে রাখুন, ছাড়ুন']),
  hipSwitch: () => seq([P({ tor: 0, la: -30, le: 0, ra: -30, re: 0, lh: 90, lk: 90, rh: 20, rk: 120 }), P({ tor: 0, la: -30, le: 0, ra: -30, re: 0, lh: 20, lk: 120, rh: 90, rk: 90 })], 2600, 'hips', [['Knees drop side to side', 'হাঁটু এপাশ-ওপাশ']]),
  greatest: () => seq([LUNGE, P({ ...LUNGE, tor: 40, la: 0, ra: 0 }), P({ ...LUNGE, tor: 20, la: 180, le: 0, ra: 0 })], 3600, 'full', [undefined, ['Elbow to the instep', 'কনুই পায়ের পাতার কাছে'], ['Reach up and look up', 'ওপরে হাত, ওপরে তাকান']]),
  hula: () => seq([P({ la: 90, le: 90, ra: 90, re: 90, x: -0.02 }), P({ la: 90, le: 90, ra: 90, re: 90, x: 0.02 })], 600, 'core', [['Rock the hips', 'কোমর দোলান']]),
  ropeSkip: (o = {}) => loop(P({ la: 30, le: 60, ra: 30, re: 60 }), P({ la: 30, le: 60, ra: 30, re: 60, lift: 0.05, lk: 10, rk: 10 }), 600, 'calves', o.cue ?? ['Small hops on the balls of the feet', 'পায়ের সামনের দিকে ছোট লাফ']),
  ball: () => seq([P({ la: 30, le: 100, ra: 30, re: 100 }), P({ la: 170, le: 10, ra: 170, re: 10, lift: 0.02 })], 1400, 'arms', [['Throw up, catch with both hands', 'ওপরে ছুড়ুন, দুই হাতে ধরুন']]),
};

// ---- Phase 4: prayer, wudu, breathing, stretch, recovery, face (every guided step gets a how-to demo) ----
const QIYAM = P({ la: 22, le: 95, ra: 22, re: 95 });
const KNEEL_SIT = P({ tor: 0, la: 40, le: 40, ra: 40, re: 40, lh: 90, lk: 175, rh: 90, rk: 175 });
const SUJUD = P({ tor: 118, hd: -10, la: 28, le: 70, ra: 28, re: 70, lh: 22, lk: 112, rh: 22, rk: 112 });
const RUKU = P({ tor: 88, hd: -4, la: -18, le: 0, ra: -18, re: 0 });
const CROSS = P({ tor: 0, la: 30, le: 140, ra: 30, re: 140, lh: 90, lk: 160, rh: 80, rk: 165 }); // seated cross-legged
const DUA = P({ la: 48, le: 78, ra: 48, re: 78 });
const FACE_HANDS = P({ la: 28, le: 150, ra: 28, re: 150 });
Object.assign(A, {
  salah: (o: any = {}) => {
    const m: Record<string, Anim> = {
      intention: hold(QIYAM, 'full', ['Stand facing the qibla, intend in the heart', 'কিবলার দিকে দাঁড়িয়ে মনে নিয়ত করুন']),
      takbir: seq([P({}), P({ la: 30, le: 150, ra: 30, re: 150 }), QIYAM], 3000, 'arms', [undefined, ['Hands to the ears: Allahu Akbar', 'হাত কান পর্যন্ত: আল্লাহু আকবার'], ['Fold the hands', 'হাত বাঁধুন']]),
      qiyam: hold(QIYAM, 'full', [o.cue?.[0] ?? 'Stand still, eyes on the place of sujud', o.cue?.[1] ?? 'স্থির দাঁড়ান, চোখ সিজদার জায়গায়']),
      ruku: seq([QIYAM, RUKU, RUKU], 4000, 'back', [undefined, ['Back flat, hands on the knees', 'পিঠ সমান, হাত হাঁটুতে'], ['Subhana Rabbiyal Azim x3', 'সুবহানা রব্বিয়াল আযীম ×৩']]),
      qawmah: seq([RUKU, P({}), P({})], 3500, 'full', [undefined, ['Stand straight up: Sami Allahu liman hamidah', 'সোজা দাঁড়ান: সামিআল্লাহু লিমান হামিদাহ']]),
      sujud: seq([P({}), KNEEL_SIT, SUJUD, SUJUD], 5000, 'full', [undefined, undefined, ['Forehead, nose, palms, knees and toes down', 'কপাল, নাক, হাত, হাঁটু, পায়ের আঙুল মাটিতে'], ['Subhana Rabbiyal Ala x3', 'সুবহানা রব্বিয়াল আলা ×৩']]),
      jalsa: seq([SUJUD, KNEEL_SIT, KNEEL_SIT, SUJUD], 5000, 'full', [undefined, ['Sit calmly between the two sujud', 'দুই সিজদার মাঝে শান্তভাবে বসুন']]),
      tashahhud: hold(P({ ...KNEEL_SIT, ra: 40, re: 55 }), 'full', ['Sit, right index finger raised at the shahada', 'বসুন, শাহাদাতে ডান তর্জনী তুলুন']),
      salam: seq([P({ ...STAND_F, lh: 90, lk: 175, rh: 90, rk: 175, la: 20, ra: 20, le: 60, re: 60 }), P({ ...STAND_F, lh: 90, lk: 175, rh: 90, rk: 175, la: 20, ra: 20, le: 60, re: 60, hd: 22 }), P({ ...STAND_F, lh: 90, lk: 175, rh: 90, rk: 175, la: 20, ra: 20, le: 60, re: 60 }), P({ ...STAND_F, lh: 90, lk: 175, rh: 90, rk: 175, la: 20, ra: 20, le: 60, re: 60, hd: -22 })], 4000, 'neck', [['Turn right, then left: Assalamu alaikum wa rahmatullah', 'ডানে তারপর বামে: আসসালামু আলাইকুম ওয়া রহমাতুল্লাহ']], 'front'),
      seated: hold(P({ ...SEAT, la: 22, le: 95, ra: 22, re: 95 }), 'full', ['Pray seated; bow a little for ruku, more for sujud', 'বসে নামাজ; রুকুতে অল্প, সিজদায় বেশি ঝুঁকুন'], 'side', { props: chair }),
    };
    const a = m[o.pos ?? 'qiyam'];
    if (o.pos !== 'seated') a.props = [...(a.props ?? []), { type: 'mat', anchor: 'floor' }];
    return a;
  },
  dua: (o: any = {}) => hold(o.seated === false ? DUA : P({ ...KNEEL_SIT, la: 48, le: 78, ra: 48, re: 78 }), 'arms', o.cue ?? ['Raise the palms, ask with a present heart', 'হাত তুলে মনোযোগ দিয়ে চান']),
  dhikr: (o: any = {}) => loop(P({ ...KNEEL_SIT, ra: 40, re: 100 }), P({ ...KNEEL_SIT, ra: 40, re: 108, sh: 0.004 }), 1500, 'arms', o.cue ?? ['Count on the fingers, calm and slow', 'আঙুলে গুনে, শান্তভাবে ধীরে']),
  recite: (o: any = {}) => hold(P({ ...CROSS, la: 50, le: 50, ra: 50, re: 50, hd: -14 }), 'full', o.cue ?? ['Read slowly with understanding', 'বুঝে ধীরে পড়ুন'], 'side', { props: [{ type: 'book', anchor: 'hands' }] }),
  meditate: (o: any = {}) => loop(CROSS, P({ ...CROSS, sh: 0.012 }), o.ms ?? 5000, 'core', o.cue ?? ['Sit tall, breathe in… and out', 'সোজা বসুন, শ্বাস নিন… ছাড়ুন']),
  bow: () => seq([P({ la: 30, le: 140, ra: 30, re: 140 }), KNEEL_SIT, P({ ...SUJUD, la: 60, le: 20, ra: 60, re: 20 }), KNEEL_SIT], 6000, 'full', [undefined, undefined, ['Bow slowly with respect', 'ধীরে শ্রদ্ধায় প্রণাম']]),
  wudu: (o: any = {}) => {
    const m: Record<string, [Pose, Pose, string, [string, string]]> = {
      hands: [P({ la: 40, le: 80, ra: 40, re: 80 }), P({ la: 46, le: 70, ra: 36, re: 90 }), 'arms', ['Wash both hands to the wrists, 3 times', 'দুই হাত কবজি পর্যন্ত ৩ বার ধুন']],
      mouth: [P({ la: 40, le: 80, ra: 20, re: 40 }), P({ la: 30, le: 150, ra: 20, re: 40, hd: -8 }), 'arms', ['Rinse the mouth and nose, 3 times each', 'কুলি ও নাকে পানি, প্রতিটা ৩ বার']],
      face: [P({ la: 40, le: 80, ra: 40, re: 80, tor: 12 }), P({ ...FACE_HANDS, tor: 12, hd: -6 }), 'full', ['Wash the whole face, 3 times', 'পুরো মুখ ৩ বার ধুন']],
      arms: [P({ la: 60, le: 90, ra: 20, re: 10 }), P({ la: 60, le: 90, ra: 50, re: 100 }), 'arms', ['Right arm then left, up to the elbows, 3 times', 'আগে ডান পরে বাম হাত কনুই পর্যন্ত ৩ বার']],
      head: [P({ la: 150, le: 120, ra: 150, re: 120 }), P({ la: 110, le: 150, ra: 110, re: 150 }), 'arms', ['Wet hands over the head, ears and neck', 'ভেজা হাত মাথা, কান ও ঘাড়ে মাসেহ']],
      feet: [P({ tor: 40, la: 40, le: 20, ra: 40, re: 20, lh: 70, lk: 80 }), P({ tor: 50, la: 60, le: 10, ra: 60, re: 10, lh: 70, lk: 80 }), 'legs', ['Right foot then left, up to the ankles, 3 times', 'আগে ডান পরে বাম পা গোড়ালি পর্যন্ত ৩ বার']],
    };
    const [a, b, hl, cue] = m[o.step ?? 'hands'];
    return loop(a, b, 2600, hl, cue);
  },
  stretch: (o: any = {}) => {
    const m: Record<string, [Pose, string, [string, string], ('side' | 'front')?]> = {
      calf: [P({ tor: 20, la: 90, le: 10, ra: 90, re: 10, lh: 30, lk: 30, rh: -30, rk: 0 }), 'calves', ['Back heel stays down', 'পেছনের গোড়ালি মাটিতে']],
      chest: [P({ la: -40, le: 10, ra: -40, re: 10, hd: 8 }), 'chest', ['Hands behind, open the chest', 'হাত পেছনে, বুক খুলুন']],
      child: [P({ tor: 125, hd: -10, la: 170, le: 0, ra: 170, re: 0, lh: 50, lk: 140, rh: 50, rk: 140 }), 'back', ['Hips to heels, arms long', 'নিতম্ব গোড়ালিতে, হাত লম্বা']],
      desk: [P({ ...SEAT, la: 175, le: 0, ra: 175, re: 0, tor: -5 }), 'back', ['Reach up tall, then relax', 'ওপরে লম্বা হোন, তারপর ছাড়ুন']],
      hamstring: [P({ tor: 70, la: 60, le: 0, ra: 60, re: 0, lh: 0, lk: 0, rh: 0, rk: 0 }), 'legs', ['Hinge forward, knees soft', 'সামনে ঝুঁকুন, হাঁটু নরম']],
      quad: [P({ ra: -20, re: 40, rh: -10, rk: 160, la: 90, le: 0 }), 'legs', ['Heel to the seat, knees together', 'গোড়ালি নিতম্বে, হাঁটু পাশাপাশি']],
      shoulder: [P({ ...STAND_F, la: 90, le: 0, ra: 60, re: 120 }), 'shoulders', ['Pull the arm across the chest', 'হাত বুকের ওপর দিয়ে টানুন'], 'front'],
      twist: [P({ ...CROSS, la: 70, le: 60, ra: -20, re: 10, tor: 4 }), 'back', ['Sit tall, turn slowly', 'সোজা বসে ধীরে ঘুরুন']],
    };
    const [p, hl, cue, v] = m[o.kind ?? 'hamstring'];
    return hold(p, hl, cue, v ?? 'side');
  },
  lying: (o: any = {}) => {
    if (o.kind === 'heel') return loop(BACK_FLAT, P({ ...BACK_FLAT, rh: 130, rk: 100 }), 3000, 'legs', ['Slide the heel toward you, then back', 'গোড়ালি কাছে টানুন, আবার সোজা']);
    if (o.kind === 'tilt') return loop(P({ ...BACK, la: 60, ra: 60 }), P({ ...BACK, la: 60, ra: 60, tor: -96 }), 3000, 'core', ['Flatten the lower back gently', 'কোমরের নিচ আলতো চেপে সমান করুন']);
    if (o.kind === 'ankle') return loop(P({ ...BACK_FLAT }), P({ ...BACK_FLAT, lift: 0.005, sh: 0.005 }), 1400, 'calves', ['Point and flex the feet', 'পায়ের পাতা সামনে-পেছনে']);
    return loop(P({ ...BACK_FLAT, la: 30, ra: 30 }), P({ ...BACK_FLAT, la: 30, ra: 30, sh: 0.01 }), 6000, 'core', o.cue ?? ['Lie still, relax each part', 'স্থির শুয়ে প্রতিটি অংশ ঢিলা করুন']);
  },
  faceMove: (o: any = {}) => loop(FACE_HANDS, P({ ...FACE_HANDS, le: 156, la: 30, hd: o.tilt ?? 0, sh: 0.003 }), o.ms ?? 2200, 'neck', o.cue ?? ['Gentle, slow and relaxed', 'আলতো, ধীরে ও আরামে'], 'front'),
  faceHold: (o: any = {}) => hold(P({ ...STAND_F, hd: o.tilt ?? 0, la: 8, ra: 8 }), 'neck', o.cue ?? ['Hold, then relax', 'ধরে রাখুন, তারপর ছাড়ুন'], 'front'),
  skin: (o: any = {}) => loop(P({ la: 30, le: 140, ra: 30, re: 140 }), P({ la: 34, le: 150, ra: 24, re: 130 }), 2000, 'arms', o.cue ?? ['Gentle circles', 'আলতো বৃত্তে'], 'front'),
});

/** Every exercise and kids item -> its archetype and options. */
const MAP: Record<string, [string, any?]> = {
  'ankle-circles': ['seated', { kind: 'toe' }], 'arm-circles': ['armCircle'], 'arm-pulse': ['lateralRaise', { ms: 600, cue: ['Small pulses at shoulder height', 'কাঁধ সমান উচ্চতায় ছোট ঝাঁকুনি'] }], 'backpack-row': ['row'], 'backpack-squat': ['squat'],
  badminton: ['racket'], 'bear-hold': ['plank', { knee: true }], 'bicycle-crunch': ['bicycle'], 'bird-dog': ['quadKick', { kind: 'birddog' }], 'bird-dog-hold': ['birdDogHold'], 'bottle-curl': ['curl'], 'bottle-press': ['press'],
  'bottle-row': ['row'], 'boxer-shuffle': ['shuffle', { ms: 500, lift: 0.03 }], 'bridge-march': ['bridge', { march: true }], 'bridge-yoga': ['bridge', { hold: true }], 'brisk-walk': ['walk'], 'broad-jump': ['squatJump', { high: 0.08 }],
  burpee: ['burpee'], 'butt-kicks': ['buttKick'], 'calf-raise': ['calfRaise'], 'cat-camel-standing': ['catCamel', { standing: true }], 'chair-calf-toe': ['seated', { kind: 'heel' }], 'chair-dip': ['dip'], 'chair-hip-march': ['seated', { kind: 'march' }],
  'chair-jacks': ['jacks', { seated: true }], 'chair-leg-extension': ['seated', { kind: 'extend' }], 'chair-pose': ['chairPose'], 'chair-punch': ['punch', { seated: true }], 'chair-shoulder-press': ['press', { seated: true }], 'chair-side-bend': ['sideBend', { seated: true }],
  'chair-squat': ['seated', { kind: 'sitStand' }], 'chair-toe-tap': ['seated', { kind: 'toe' }], 'chair-twist': ['torsoTwist', { seated: true }], 'chin-tuck': ['neck', { tuck: true }], clamshell: ['sideLying', { clam: true }], cobra: ['cobra'], cricket: ['racket'],
  'cross-body-mountain': ['plankMove'], crunch: ['crunch', { hands: 'head' }], 'curtsy-lunge': ['curtsy'], cycling: ['cycle'], 'dance-cardio': ['dance'], 'dead-bug': ['deadBug'], 'dead-bug-arms': ['deadBug', { armsOnly: true }], 'deep-squat-hold': ['squatHold', { deep: true }],
  'desk-pushup': ['pushup', { base: 'incline', prop: 'table' }], 'desk-shrug': ['shrug'], 'desk-squat': ['seated', { kind: 'sitStand' }], 'donkey-kick': ['quadKick'], 'downward-dog': ['dog'], 'eye-break': ['eye'], 'farmer-carry': ['carry'], 'fast-feet': ['march', { ms: 400, lift: 0.02 }],
  'fire-hydrant': ['quadKick', { kind: 'hydrant' }], 'flutter-kick': ['flutter'], football: ['kick'], 'front-raise': ['frontRaise'], gardening: ['garden'], 'glute-bridge': ['bridge'], 'glute-squeeze': ['squeeze'], 'good-morning': ['goodMorning'],
  'half-burpee': ['burpee', { step: true }], 'heel-raise-seated': ['seated', { kind: 'heel' }], 'heel-to-toe-walk': ['walk', { cue: ['Heel touches the toes each step', 'প্রতি পায়ে গোড়ালি আঙুল ছোঁবে'], hl: 'legs' }], 'heel-touch': ['heelTouch'], 'high-knees': ['march', { high: true, lift: 0.03, ms: 600 }],
  'hip-circles': ['hipCircle'], 'hip-opener-90': ['hipSwitch'], 'hollow-hold': ['hollow'], 'house-sweeping': ['sweep'], 'hula-hoop': ['hula'], inchworm: ['inchworm'], 'incline-pushup': ['pushup', { base: 'incline', prop: 'step' }], 'inner-thigh-lift': ['sideLying', { inner: true }],
  'isometric-chest': ['chest'], 'jog-easy': ['walk', { run: true }], 'jump-lunge': ['jumpLunge'], 'jumping-jacks': ['jacks'], 'knee-plank': ['plank', { knee: true }], 'knee-strike': ['punch', { kind: 'knee' }], 'lateral-band-walk': ['shuffle', { ms: 1400, lift: 0 }],
  'lateral-raise': ['lateralRaise'], 'lateral-shuffle': ['shuffle'], 'leg-raise': ['legRaise'], 'leg-swing': ['legSwing'], lunge: ['lunge'], 'march-arms': ['march'], 'march-in-place': ['march'], 'mountain-climber': ['plankMove'], 'neck-rolls': ['neck'],
  'overhead-punch': ['punch', { kind: 'overhead' }], 'pelvic-floor': ['squeeze', { lying: true, hl: 'core', cue: ['Lift and hold for 5, then relax', '৫ গুনে ধরে রাখুন, তারপর ছাড়ুন'] }], 'pike-pushup': ['pushup', { base: 'pike' }], plank: ['plank'], 'plank-hip-dip': ['plankMove', { kind: 'dip' }],
  'plank-jack': ['plankMove', { kind: 'jack' }], 'plank-shoulder-tap': ['plankMove', { kind: 'tap' }], 'plank-up-down': ['plankMove', { kind: 'updown' }], 'play-with-kids': ['dance'], 'pretend-skip': ['ropeSkip'], 'prone-y-raise': ['superman', { y: true }], 'pulse-squat': ['pulse'],
  punches: ['punch'], pushup: ['pushup'], 'pushup-decline': ['pushup', { base: 'decline' }], 'pushup-diamond': ['pushup', { hl: 'arms', cue: ['Hands make a diamond under the chest', 'বুকের নিচে হাতে হীরার আকার'] }], 'pushup-knee': ['pushup', { base: 'knee' }],
  'pushup-table': ['pushup', { base: 'incline', prop: 'table' }], 'pushup-wall': ['pushup', { base: 'wall' }], 'pushup-wide': ['pushup', { cue: ['Hands wider than the shoulders', 'হাত কাঁধের চেয়ে চওড়া'] }], 'reverse-crunch': ['legRaise', { reverse: true }], 'reverse-fly': ['reverseFly'],
  'reverse-lunge': ['lunge', { reverse: true }], 'rowing-towel': ['row', { ms: 1200 }], 'run-strides': ['walk', { run: true }], 'russian-twist': ['twist'], 'seated-arm-raise': ['seated', { kind: 'arm' }], 'seated-knee-lift': ['seated', { kind: 'knee' }], 'seated-march': ['seated', { kind: 'march' }],
  'shadow-badminton': ['shuffle', { ms: 700 }], 'shadow-boxing': ['punch', { ms: 700 }], 'shoulder-tap': ['plankMove', { kind: 'tap' }], 'side-leg-raise': ['sideLying'], 'side-lunge': ['sideLunge'], 'side-lying-leg-lift': ['sideLying'], 'side-plank': ['sidePlank'],
  'side-plank-knee': ['sidePlank', { knee: true }], 'side-step-wall': ['shuffle', { ms: 1600, lift: 0 }], 'single-leg-bridge': ['bridge', { single: true }], 'single-leg-calf-raise': ['calfRaise', { single: true }], 'sit-to-stand-slow': ['seated', { kind: 'sitStand', ms: 5000 }], skater: ['skater'],
  skipping: ['ropeSkip'], 'split-squat': ['splitSquat'], squat: ['squat'], 'squat-hold': ['squatHold'], 'squat-jump': ['squatJump'], 'squat-thrust': ['burpee', { thrust: true, ms: 2600 }], 'squat-to-reach': ['squat', { arms: 'up' }], 'stair-climb': ['stepUp', { ms: 1400 }],
  'stair-steps': ['stepUp'], 'stairs-home': ['stepUp', { ms: 1400 }], 'standing-balance': ['balance', { chair: true }], 'standing-crunch': ['punch', { kind: 'knee' }], 'standing-kickback': ['legSwing'], 'standing-side-leg': ['sideLying'], 'star-jump': ['jacks', { star: true }],
  'step-jacks': ['jacks', { step: true }], 'step-up': ['stepUp'], 'sumo-squat': ['sumo'], 'sun-salute-easy': ['sunSalute'], superman: ['superman'], swimmer: ['superman', { swim: true }], swimming: ['swim'], 'table-tennis': ['racket'], 'thread-needle': ['thread'],
  'toe-raise': ['calfRaise', { ms: 1400 }], 'toe-reach': ['toeReach'], 'torso-twist': ['torsoTwist'], 'towel-row': ['row'], 'tree-pose': ['tree'], 'tricep-dip': ['dip'], 'tuck-jump': ['squatJump', { high: 0.16 }], uppercut: ['punch', { kind: 'uppercut' }], 'v-up-tuck': ['tuckUp'],
  'walk-after-meal': ['walk'], 'walk-incline': ['walk', { cue: ['Lean slightly into the slope', 'ঢালের দিকে একটু ঝুঁকুন'] }], 'walk-indoor': ['walk'], 'walk-interval': ['walk', { run: true }], 'walk-roof': ['walk'], 'walking-lunge': ['lunge'], 'wall-angels': ['wallAngel'],
  'wall-pushup-plus': ['pushup', { base: 'wall' }], 'wall-sit': ['squatHold', { wall: true }], 'wall-slide': ['wallAngel'], 'wall-squat-hold': ['squatHold', { high: true }], 'warrior-two': ['warrior'], 'world-greatest': ['greatest'], 'wrist-circles': ['armCircle', { ms: 800 }],
  // Kids (kid character)
  'kids-animal-walk': ['bear'], 'kids-balance': ['balance', { kids: true }], 'kids-ball-toss': ['ball'], 'kids-balloon': ['reach', { jump: true, cue: ['Tap the balloon up', 'বেলুন ওপরে ঠেলুন'] }], 'kids-balloon-breath': ['breathe', { arms: true }], 'kids-bunny-hops': ['bunny'],
  'kids-crab-walk': ['crab'], 'kids-dance': ['dance'], 'kids-hopscotch': ['hopKid'], 'kids-jump-rope': ['ropeSkip'], 'kids-obstacle': ['walk', { run: true }], 'kids-simon-says': ['reach', { cue: ['Simon says: hands up!', 'সাইমন বলে: হাত ওপরে!'] }], 'kids-star-jumps': ['jacks', { star: true }],
  'kids-stretch-tree': ['tree'], 'kids-superhero': ['squat', { arms: 'up' }], 'kids-yoga-cat': ['catCamel'],
};

// Phase 4: every non-exercise guided step.
const S = (pos: string, cue?: [string, string]) => ['salah', { pos, cue }] as [string, any];
const R = (cue: [string, string]) => ['recite', { cue }] as [string, any];
const D = (cue: [string, string]) => ['dhikr', { cue }] as [string, any];
const U = (cue: [string, string]) => ['dua', { cue }] as [string, any];
Object.assign(MAP, {
  'salah-intention': S('intention'), 'salah-takbir': ['salah', { pos: 'takbir' }], 'salah-thana': S('qiyam', ['Recite the thana quietly', 'চুপে চুপে সানা পড়ুন']),
  'salah-fatiha': S('qiyam', ['Recite al-Fatiha', 'সূরা ফাতিহা পড়ুন']), 'salah-surah': S('qiyam', ['Recite a short surah', 'একটি ছোট সূরা পড়ুন']),
  'salah-ruku': ['salah', { pos: 'ruku' }], 'salah-qawmah': ['salah', { pos: 'qawmah' }], 'salah-sujud': ['salah', { pos: 'sujud' }], 'salah-jalsa': ['salah', { pos: 'jalsa' }],
  'salah-tashahhud': ['salah', { pos: 'tashahhud' }], 'salah-durood': ['salah', { pos: 'tashahhud' }], 'salah-salam': ['salah', { pos: 'salam' }], 'seated-prayer': ['salah', { pos: 'seated' }],
  'wudu-intention': U(['Say Bismillah and intend wudu', 'বিসমিল্লাহ বলে ওযুর নিয়ত করুন']), 'wudu-hands': ['wudu', { step: 'hands' }], 'wudu-mouth-nose': ['wudu', { step: 'mouth' }],
  'wudu-face': ['wudu', { step: 'face' }], 'wudu-arms': ['wudu', { step: 'arms' }], 'wudu-head': ['wudu', { step: 'head' }], 'wudu-feet': ['wudu', { step: 'feet' }],
  'wudu-dua': ['dua', { seated: false, cue: ['Look up and recite the shahada', 'ওপরে তাকিয়ে কালিমা শাহাদাত পড়ুন'] }],
  'azan-answer': ['dua', { seated: false, cue: ['Repeat each phrase after the muadhin', 'মুয়াজ্জিনের প্রতিটি বাক্য আপনিও বলুন'] }],
  'after-adhan-dua': ['dua', { seated: false }], 'jumuah-checklist': R(['Bath, clean clothes, early to the masjid, Surah Kahf', 'গোসল, পরিষ্কার জামা, আগে মসজিদে, সূরা কাহফ']),
  'ayat-kursi': R(['Recite Ayat al-Kursi', 'আয়াতুল কুরসি পড়ুন']), 'after-salah-ayat': R(['Recite after the salah', 'নামাজের পরে পড়ুন']), 'baqarah-last-two': R(['Recite the last two ayat of al-Baqarah', 'সূরা বাকারার শেষ দুই আয়াত পড়ুন']),
  'mulk-before-sleep': R(['Recite Surah al-Mulk before sleep', 'ঘুমের আগে সূরা মুলক পড়ুন']), 'morning-adhkar': R(['Morning adhkar, calm and slow', 'সকালের যিকির, শান্তভাবে']), 'evening-adhkar': R(['Evening adhkar, calm and slow', 'সন্ধ্যার যিকির, শান্তভাবে']),
  'istighfar-100': D(['Astaghfirullah, 100 times on the fingers', 'আস্তাগফিরুল্লাহ, আঙুলে ১০০ বার']), 'sleep-tasbih': D(['33 Subhanallah, 33 Alhamdulillah, 34 Allahu Akbar', '৩৩ সুবহানাল্লাহ, ৩৩ আলহামদুলিল্লাহ, ৩৪ আল্লাহু আকবার']),
  'christian-bible-reading': R(['Read a passage slowly', 'একটি অংশ ধীরে পড়ুন']), 'christian-psalm23': R(['Read Psalm 23', 'সাম ২৩ পড়ুন']), 'christian-verse': R(['Read and reflect on one verse', 'একটি পদ পড়ে ভাবুন']),
  'christian-rosary': D(['Pray one bead at a time', 'এক একটি দানায় প্রার্থনা']), 'hindu-gita': R(['Read a verse of the Gita', 'গীতার একটি শ্লোক পড়ুন']), 'hindu-japa': D(['One mantra for each bead', 'প্রতিটি দানায় একটি মন্ত্র']),
  'buddhist-dhammapada': R(['Read one verse with attention', 'মনোযোগে একটি শ্লোক পড়ুন']), 'buddhist-bows': ['bow'], 'hindu-surya': ['bow'],
  'buddhist-walking': ['walk', { cue: ['Slow steps, feel each foot', 'ধীর পা, প্রতিটি পদক্ষেপ অনুভব করুন'] }], 'buddhist-anapana': ['meditate', { cue: ['Watch the breath at the nostrils', 'নাকে শ্বাস খেয়াল করুন'] }],
  'hindu-om': ['meditate', { cue: ['Chant Om on a long out-breath', 'লম্বা শ্বাস ছাড়তে ছাড়তে ওম']}], 'hindu-sandhya': ['meditate'], 'hindu-shanti': ['meditate'], 'hindu-gayatri': ['meditate'], 'hindu-mahamrityunjaya': ['meditate'],
  'hindu-aarti': ['skin', { cue: ['Circle the lamp gently', 'আলতো করে প্রদীপ ঘোরান'] }], 'hindu-diya': ['dua', { seated: false, cue: ['Light the lamp with a calm mind', 'শান্ত মনে প্রদীপ জ্বালান'] }],
  'hindu-tulsi': ['dua', { seated: false }], 'hindu-sankalp': ['dua'], 'buddhist-refuge': ['dua'], 'buddhist-precepts': ['dua'], 'buddhist-vandana': ['dua'], 'buddhist-merit': ['dua'], 'buddhist-meal-reflection': ['dua'],
  'christian-grace': ['dua'], 'christian-lords-prayer': ['dua'], 'christian-morning-offering': ['dua'], 'christian-night-prayer': ['dua'], 'christian-intercession': ['dua'], 'christian-examen': ['meditate', { cue: ['Look back on the day with gratitude', 'কৃতজ্ঞতা নিয়ে দিনটা ফিরে দেখুন'] }],
  // breathing + quiet time
  'belly-breathing': ['breathe'], 'box-breathing': ['meditate', { ms: 16000, cue: ['In 4, hold 4, out 4, hold 4', '৪ গুনে নিন, ৪ ধরুন, ৪ ছাড়ুন, ৪ থামুন'] }],
  'breath-4-6': ['meditate', { ms: 10000, cue: ['In for 4, out for 6', '৪ গুনে নিন, ৬ গুনে ছাড়ুন'] }], 'body-scan': ['lying', { cue: ['Move your attention from toes to head', 'পা থেকে মাথা পর্যন্ত মনোযোগ নিন'] }],
  'quiet-body-relax': ['lying'], 'silent-sit': ['meditate'], metta: ['meditate', { cue: ['Wish yourself and others well', 'নিজের ও অন্যদের মঙ্গল কামনা করুন'] }],
  'quiet-gratitude': ['meditate', { cue: ['Think of three things you are thankful for', 'তিনটি কৃতজ্ঞতার কথা ভাবুন'] }], 'quiet-three-good': ['meditate', { cue: ['Recall three good moments today', 'আজকের তিনটি ভালো মুহূর্ত মনে করুন'] }],
  'quiet-intention': ['meditate'], 'quiet-kindness': ['meditate'], 'quiet-nature': ['walk', { cue: ['Notice sounds, colours and air', 'শব্দ, রং আর বাতাস খেয়াল করুন'] }], 'quiet-plan-tomorrow': ['meditate'],
  'quiet-reflection': ['meditate'], 'quiet-digital-sunset': ['meditate', { cue: ['Phone away, lights low', 'ফোন দূরে, আলো কম'] }],
  // stretch + recovery
  'calf-stretch': ['stretch', { kind: 'calf' }], 'cat-cow': ['catCamel'], 'chest-opener': ['stretch', { kind: 'chest' }], 'child-pose': ['stretch', { kind: 'child' }], 'desk-stretch': ['stretch', { kind: 'desk' }],
  'hamstring-stretch': ['stretch', { kind: 'hamstring' }], 'quad-stretch': ['stretch', { kind: 'quad' }], 'shoulder-stretch': ['stretch', { kind: 'shoulder' }], 'spinal-twist': ['stretch', { kind: 'twist' }],
  'ankle-pumps': ['lying', { kind: 'ankle' }], 'gentle-walk': ['walk'], 'heel-slides': ['lying', { kind: 'heel' }], 'pelvic-tilt': ['lying', { kind: 'tilt' }], 'shoulder-rolls': ['shrug'], 'sit-and-breathe': ['breathe'],
  // face + skin
  'face-brow-hold': ['faceMove', { cue: ['Fingers on the brows, lift gently', 'ভ্রুতে আঙুল, আলতো তুলুন'] }], 'face-cheek-lift': ['faceHold', { cue: ['Smile wide, lift the cheeks', 'চওড়া হাসি, গাল ওপরে'] }],
  'face-cheek-puff': ['faceHold', { cue: ['Puff air from cheek to cheek', 'এক গাল থেকে অন্য গালে বাতাস'] }], 'face-eye-palming': ['faceMove', { ms: 4000, cue: ['Warm palms over closed eyes', 'বন্ধ চোখে উষ্ণ তালু'] }],
  'face-fish': ['faceHold', { cue: ['Suck in the cheeks, hold', 'গাল ভেতরে টানুন, ধরে রাখুন'] }], 'face-forehead-smooth': ['faceMove', { cue: ['Smooth the forehead outward', 'কপাল বাইরের দিকে মসৃণ করুন'] }],
  'face-jaw-massage': ['faceMove', { cue: ['Small circles along the jaw', 'চোয়ালে ছোট বৃত্ত'] }], 'face-jaw-release': ['faceHold', { cue: ['Let the jaw hang loose', 'চোয়াল ঢিলা ছেড়ে দিন'] }],
  'face-lion': ['faceHold', { cue: ['Eyes wide, tongue out, breathe out', 'চোখ বড়, জিভ বের, শ্বাস ছাড়ুন'] }], 'face-neck-lift': ['faceHold', { tilt: 14, cue: ['Look up, push the lower lip up', 'ওপরে তাকান, নিচের ঠোঁট ওপরে'] }],
  'face-neck-stretch': ['neck'], 'face-smile-hold': ['faceHold', { cue: ['Smile and hold 10 seconds', 'হেসে ১০ সেকেন্ড ধরে রাখুন'] }], 'face-temple-massage': ['faceMove', { cue: ['Slow circles at the temples', 'কপালের পাশে ধীরে বৃত্ত'] }],
  'face-tongue-press': ['faceHold', { tilt: 6, cue: ['Press the tongue to the roof of the mouth', 'জিভ তালুতে চাপুন'] }],
  'skin-cleanse': ['skin', { cue: ['Gentle circles with a mild cleanser, rinse', 'হালকা ক্লিনজারে আলতো বৃত্ত, ধুয়ে ফেলুন'] }], 'skin-night-cleanse': ['skin', { cue: ['Wash off the day before bed', 'ঘুমের আগে দিনের ময়লা ধুয়ে ফেলুন'] }],
  'skin-moisturise': ['skin', { cue: ['Pat in a little moisturiser', 'অল্প ময়েশ্চারাইজার আলতো লাগান'] }], 'skin-sunscreen': ['skin', { cue: ['Two finger lengths of sunscreen', 'দুই আঙুল সমান সানস্ক্রিন'] }],
  'skin-lip-care': ['skin', { cue: ['A thin layer of lip balm', 'পাতলা করে লিপ বাম'] }], 'skin-water-check': ['dua', { seated: false, cue: ['Drink a glass of water', 'এক গ্লাস পানি পান করুন'] }],
});
/** Kind fallback so a new item added in admin still gets a demo instead of a bare timer. */
const KIND_FALLBACK: Record<string, [string, any?]> = { PRAYER: ['dua'], BREATHING: ['meditate'], FACE: ['faceHold'], RECOVERY: ['breathe'], STRETCH: ['stretch'], KIDS: ['dance'], EXERCISE: ['march'] };

/** Build the animation row for one activity item. Unknown slugs fall back to a gentle march so no step is a bare timer. */
export function animationFor(slug: string, kind: string, formCue?: { en: string; bn: string } | null) {
  const [name, opts] = MAP[slug] ?? (slug.startsWith('dhikr-') ? D(['Count on the fingers, calm and slow', 'আঙুলে গুনে, শান্তভাবে ধীরে']) : undefined) ?? KIND_FALLBACK[kind] ?? ['march', {}];
  const anim = A[name](opts ?? {});
  if (kind === 'KIDS') anim.character = 'kid';
  // The item's own form cue shows on the hardest frame.
  if (formCue?.en) { const mid = anim.frames[Math.floor(anim.frames.length / 2)]; mid.cue = formCue; }
  return { itemSlug: slug, archetype: name, view: anim.v, repDurationMs: anim.ms, hold: !!anim.hold, keyframes: anim.frames, props: anim.props ?? [], character: anim.character ?? 'adult' };
}
export const animatedSlugs = Object.keys(MAP);
