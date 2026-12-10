'use client';

import { CheckCircle2, Pause, Play, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, lx, t, useLoad, when } from '@/lib/ui';

/**
 * Exercise animation editor (Phase 3 Part 9.3): preview, scrub keyframes, adjust joint angles and tempo, mark reviewed.
 * The maths mirror the app's painter (app/lib/ui/pose.dart) so what you see here is what users see.
 */
const KEYS = ['tor', 'hd', 'la', 'le', 'ra', 're', 'lh', 'lk', 'rh', 'rk', 'x', 'lift', 'sh'] as const;
const LABEL: Record<string, [string, string]> = {
  tor: ['Torso lean', 'ধড়ের ঝোঁক'], hd: ['Head tilt', 'মাথার ঝোঁক'], la: ['Left arm', 'বাম হাত'], le: ['Left elbow', 'বাম কনুই'], ra: ['Right arm', 'ডান হাত'], re: ['Right elbow', 'ডান কনুই'],
  lh: ['Left hip', 'বাম উরু'], lk: ['Left knee', 'বাম হাঁটু'], rh: ['Right hip', 'ডান উরু'], rk: ['Right knee', 'ডান হাঁটু'], x: ['Shift sideways', 'পাশে সরানো'], lift: ['Lift (jump)', 'লাফের উচ্চতা'], sh: ['Shoulder nudge', 'কাঁধ নড়া'],
};
const SMALL = new Set(['x', 'lift', 'sh']);
type Pose = Record<string, number>;

const num = (v: any) => (typeof v === 'number' ? v : 0);
function poseAt(frames: any[], tt: number): Pose {
  if (!frames.length) return Object.fromEntries(KEYS.map((k) => [k, 0]));
  let a = frames[0], b = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) if (tt >= num(frames[i].t) && tt <= num(frames[i + 1].t)) { a = frames[i]; b = frames[i + 1]; break; }
  const span = num(b.t) - num(a.t);
  let u = span <= 0 ? 0 : Math.min(1, Math.max(0, (tt - num(a.t)) / span));
  u = u * u * (3 - 2 * u);
  return Object.fromEntries(KEYS.map((k) => [k, num(a.p?.[k]) + (num(b.p?.[k]) - num(a.p?.[k])) * u]));
}
const dir = (deg: number) => { const r = (deg * Math.PI) / 180; return [Math.sin(r), -Math.cos(r)]; };
function skeleton(p: Pose, front: boolean, kid: boolean) {
  const B = kid ? { torso: 0.26, neck: 0.03, head: 0.08, upper: 0.135, fore: 0.125, thigh: 0.2, shin: 0.2 } : { torso: 0.3, neck: 0.035, head: 0.065, upper: 0.16, fore: 0.15, thigh: 0.245, shin: 0.245 };
  const j: Record<string, [number, number]> = {};
  const add = (a: [number, number], d: number[], l: number): [number, number] => [a[0] + d[0] * l, a[1] + d[1] * l];
  const tr = (p.tor * Math.PI) / 180;
  const neck: [number, number] = [Math.sin(tr) * B.torso, Math.cos(tr) * B.torso + p.sh];
  j.hip = [0, 0]; j.neck = neck; j.head = add(neck, dir(180 - p.tor - p.hd), B.neck + B.head);
  for (const s of ['l', 'r']) {
    const sign = front ? (s === 'l' ? -1 : 1) : 1;
    const d = (deg: number) => { const v = dir(deg); return [v[0] * sign, v[1]]; };
    const sh: [number, number] = front ? [neck[0] + sign * 0.1, neck[1] - 0.02] : neck;
    const hp: [number, number] = front ? [sign * 0.055, 0] : [0, 0];
    j[s + 'Sh'] = sh; j[s + 'Hip'] = hp;
    j[s + 'Elbow'] = add(sh, d(p[s + 'a']), B.upper); j[s + 'Hand'] = add(j[s + 'Elbow'], d(p[s + 'a'] + p[s + 'e']), B.fore);
    j[s + 'Knee'] = add(hp, d(p[s + 'h']), B.thigh); j[s + 'Foot'] = add(j[s + 'Knee'], d(p[s + 'h'] - p[s + 'k']), B.shin);
  }
  let minY = Infinity;
  for (const [k, v] of Object.entries(j)) minY = Math.min(minY, k === 'head' ? v[1] - B.head : v[1]);
  for (const k of Object.keys(j)) j[k] = [j[k][0] + p.x, j[k][1] - minY + p.lift];
  return { j, headR: B.head };
}

function Figure({ anim, tt, size = 320 }: { anim: any; tt: number; size?: number }) {
  const frames = anim.keyframes ?? [];
  const front = anim.view === 'front', kid = anim.character === 'kid';
  const box = useMemo(() => {
    let x0 = Infinity, x1 = -Infinity, y1 = 0;
    for (let i = 0; i <= 12; i++) { const { j } = skeleton(poseAt(frames, i / 12), front, kid); for (const v of Object.values(j)) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); } }
    return { x0: x0 - 0.1, x1: x1 + 0.1, y1: y1 + 0.1 };
  }, [anim, front, kid, frames]);
  const { j, headR } = skeleton(poseAt(frames, tt), front, kid);
  const bw = Math.max(box.x1 - box.x0, 0.55), bh = Math.max(box.y1, 0.55);
  const sc = Math.min((size * 0.86) / bw, (size * 0.84) / bh), floor = size * 0.94, cx = size / 2 - ((box.x0 + box.x1) / 2) * sc;
  const P = (v: [number, number]) => [cx + v[0] * sc, floor - v[1] * sc];
  const hl = frames[0]?.hl;
  const line = (a: string, b: string, w: number, c: string, glow = false) => { const [x1, y1] = P(j[a]); const [x2, y2] = P(j[b]); return <g key={a + b}>{glow && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F6C453" strokeOpacity={0.5} strokeWidth={w + sc * 0.06} strokeLinecap="round" />}<line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={w} strokeLinecap="round" /></g>; };
  const limb = sc * 0.07, body = sc * 0.12;
  const legsHl = ['legs', 'calves', 'glutes', 'hips', 'full', 'feet'].includes(hl), armsHl = ['arms', 'shoulders', 'chest', 'hands', 'full'].includes(hl), coreHl = ['core', 'back', 'chest', 'full'].includes(hl);
  const cue = frames.reduce((best: any, f: any) => (f.cue && Math.abs(num(f.t) - tt) < 0.2 && (!best || Math.abs(num(f.t) - tt) < Math.abs(num(best.t) - tt)) ? f : best), null);
  const [hx, hy] = P(j.head);
  return (
    <div>
      <svg width={size} height={size} style={{ background: '#FBF9FE', borderRadius: 16, border: '1px solid #E7E0F3' }}>
        <line x1={size * 0.08} y1={floor + 2} x2={size * 0.92} y2={floor + 2} stroke="#E7E0F3" strokeWidth={3} strokeLinecap="round" />
        {(anim.props ?? []).map((p: any, i: number) => <text key={i} x={8} y={18 + i * 14} fontSize={11} fill="#9A8FB0">{p.type} @ {p.anchor}</text>)}
        {!front && <>{line('rHip', 'rKnee', limb * 1.15, '#8A8399', legsHl)}{line('rKnee', 'rFoot', limb, '#8A8399', legsHl)}{line('rSh', 'rElbow', limb, '#A894DD', armsHl)}{line('rElbow', 'rHand', limb * 0.92, '#A894DD', armsHl)}</>}
        {front && <>{line('lHip', 'lKnee', limb * 1.15, '#3D3550', legsHl)}{line('lKnee', 'lFoot', limb, '#3D3550', legsHl)}{line('rHip', 'rKnee', limb * 1.15, '#3D3550', legsHl)}{line('rKnee', 'rFoot', limb, '#3D3550', legsHl)}</>}
        {line('hip', 'neck', body, '#7656C9', coreHl)}
        {front && line('lSh', 'rSh', limb * 1.1, '#7656C9')}
        <circle cx={hx} cy={hy} r={headR * sc} fill="#E2AE8A" />
        {!front && <>{line('lHip', 'lKnee', limb * 1.15, '#3D3550', legsHl)}{line('lKnee', 'lFoot', limb, '#3D3550', legsHl)}</>}
        {line('lSh', 'lElbow', limb, '#7656C9', armsHl)}{line('lElbow', 'lHand', limb * 0.92, '#7656C9', armsHl)}
        {front && <>{line('rSh', 'rElbow', limb, '#7656C9', armsHl)}{line('rElbow', 'rHand', limb * 0.92, '#7656C9', armsHl)}</>}
      </svg>
      <div style={{ minHeight: 22, marginTop: 6 }}>{cue && <span className="pill warn">{lx(cue.cue)}</span>}</div>
    </div>
  );
}

export function AnimationsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/animations');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const rows: any[] = (data?.rows ?? []).filter((r: any) => !q || r.itemSlug.includes(q.toLowerCase()) || lx(r.name).toLowerCase().includes(q.toLowerCase()));
  const reviewed = (data?.rows ?? []).filter((r: any) => r.reviewedAt).length;
  return (
    <>
      <Header title={t('Exercise animations', 'ব্যায়ামের অ্যানিমেশন')} sub={t('Every exercise step shows a looping demo. Check the movement, adjust angles or tempo, then mark it reviewed. Most used first.', 'প্রতিটি ব্যায়ামের ধাপে চলমান ডেমো থাকে। নড়াচড়া দেখে কোণ বা গতি ঠিক করুন, তারপর যাচাই চিহ্ন দিন। বেশি ব্যবহৃতগুলো আগে।')} />
      {error && <div className="err">{error}</div>}
      <div className="row" style={{ gap: 12, marginBottom: 12 }}>
        <span className="pill ok">{t(`${reviewed} reviewed`, `${reviewed}টি যাচাই হয়েছে`)}</span>
        <span className="pill">{t(`${data?.rows?.length ?? 0} animations`, `${data?.rows?.length ?? 0}টি অ্যানিমেশন`)}</span>
        {data?.missing?.length > 0 && <span className="pill bad">{t(`${data.missing.length} exercises without a demo`, `${data.missing.length}টি ব্যায়ামে ডেমো নেই`)}</span>}
        <label className="search"><Search size={14} /><input placeholder={t('Search', 'খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <table className="table"><thead><tr><th>{t('Exercise', 'ব্যায়াম')}</th><th>{t('Movement', 'নড়াচড়া')}</th><th>{t('Tempo', 'গতি')}</th><th>{t('Used in', 'ব্যবহার')}</th><th>{t('Review', 'যাচাই')}</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.itemSlug} className="click" onClick={() => setOpen(r.itemSlug)}>
            <td><b>{lx(r.name) || r.itemSlug}</b><div className="sub" style={{ fontSize: 12 }}>{r.itemSlug} · {r.kind}</div></td>
            <td>{r.archetype} · {r.view}{r.character !== 'adult' ? ` · ${r.character}` : ''}{r.mediaUrl ? ' · media' : ''}</td>
            <td>{(r.repDurationMs / 1000).toFixed(1)} s{r.hold ? ` · ${t('hold', 'ধরে রাখা')}` : ''}</td>
            <td>{r.uses}</td>
            <td>{r.reviewedAt ? <span className="pill ok"><CheckCircle2 size={12} /> {when(r.reviewedAt)}</span> : <span className="pill warn">{t('Not yet', 'এখনো না')}</span>}</td>
          </tr>
        ))}</tbody></table>
      {open && <Editor slug={open} toast={toast} onClose={() => setOpen(null)} onSaved={reload} />}
    </>
  );
}

function Editor({ slug, toast, onClose, onSaved }: { slug: string; toast: (s: string) => void; onClose: () => void; onSaved: () => void }) {
  const { data, reload } = useLoad<any>(`/admin/animations/${slug}`);
  const [a, setA] = useState<any>(null);
  const [tt, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [k, setK] = useState(0);
  const [busy, setBusy] = useState(false);
  const raf = useRef<number>(0);
  useEffect(() => { if (data) setA(structuredClone(data)); }, [data]);
  useEffect(() => {
    if (!playing || !a) return;
    let start = performance.now() - tt * a.repDurationMs;
    const step = (now: number) => { setT(((now - start) % a.repDurationMs) / a.repDurationMs); raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, a?.repDurationMs]);
  if (!a) return <Drawer title={slug} onClose={onClose}><div className="sub">{t('Loading…', 'লোড হচ্ছে…')}</div></Drawer>;
  const frames: any[] = a.keyframes ?? [];
  const f = frames[k];
  const setAngle = (key: string, v: number) => setA({ ...a, keyframes: frames.map((x, i) => (i === k ? { ...x, p: { ...x.p, [key]: v } } : x)) });
  const save = async (extra: any = {}) => {
    setBusy(true);
    try {
      await api(`/admin/animations/${slug}`, 'POST', { keyframes: a.keyframes, repDurationMs: a.repDurationMs, view: a.view, character: a.character, hold: a.hold, mediaUrl: a.mediaUrl ?? null, ...extra });
      toast(t('Saved. A trainer needs to review it again.', 'সেভ হয়েছে। প্রশিক্ষককে আবার যাচাই করতে হবে।')); reload(); onSaved();
    } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  const review = async (ok: boolean) => { try { await api(`/admin/animations/${slug}/review`, 'POST', { reviewed: ok }); toast(ok ? t('Marked reviewed', 'যাচাই চিহ্ন দেওয়া হলো') : t('Review removed', 'যাচাই সরানো হলো')); reload(); onSaved(); } catch (e: any) { toast(e.message); } };
  return (
    <Drawer title={`${lx(a.item?.name) || slug}`} onClose={onClose}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <Figure anim={a} tt={tt} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost" onClick={() => setPlaying(!playing)}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
            <input type="range" min={0} max={1000} value={Math.round(tt * 1000)} style={{ flex: 1 }} onChange={(e) => { setPlaying(false); setT(Number(e.target.value) / 1000); }} />
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <label className="f"><span>{t('One rep takes (ms)', 'এক বার করতে সময় (মি.সে.)')}</span><input className="input" type="number" min={400} max={10000} value={a.repDurationMs} onChange={(e) => setA({ ...a, repDurationMs: Number(e.target.value) })} /></label>
          <div className="row" style={{ gap: 8 }}>
            <label className="f" style={{ flex: 1 }}><span>{t('View', 'দৃশ্য')}</span><select className="input" value={a.view} onChange={(e) => setA({ ...a, view: e.target.value })}><option value="side">side</option><option value="front">front</option></select></label>
            <label className="f" style={{ flex: 1 }}><span>{t('Character', 'চরিত্র')}</span><select className="input" value={a.character} onChange={(e) => setA({ ...a, character: e.target.value })}>{['adult', 'adult2', 'kid', 'senior', 'seated'].map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <label className="f"><span>{t('Lottie or video URL (replaces the pose demo)', 'লটি বা ভিডিও লিংক (পোজ ডেমোর বদলে)')}</span><input className="input" value={a.mediaUrl ?? ''} onChange={(e) => setA({ ...a, mediaUrl: e.target.value })} /></label>
          <h3>{t('Keyframes', 'কি-ফ্রেম')}</h3>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {frames.map((x, i) => <button key={i} className={`btn ${i === k ? '' : 'ghost'}`} onClick={() => { setK(i); setPlaying(false); setT(num(x.t)); }}>{i + 1} · {Math.round(num(x.t) * 100)}%</button>)}
          </div>
          {f && KEYS.map((key) => (
            <label key={key} className="row" style={{ gap: 8, fontSize: 13 }}>
              <span style={{ width: 120 }}>{t(LABEL[key][0], LABEL[key][1])}</span>
              <input type="range" style={{ flex: 1 }} min={SMALL.has(key) ? -0.3 : -180} max={SMALL.has(key) ? 0.3 : 180} step={SMALL.has(key) ? 0.005 : 1} value={num(f.p?.[key])} onChange={(e) => { setAngle(key, Number(e.target.value)); setT(num(f.t)); }} />
              <span style={{ width: 48, textAlign: 'right' }}>{SMALL.has(key) ? num(f.p?.[key]).toFixed(3) : Math.round(num(f.p?.[key]))}</span>
            </label>
          ))}
          {f?.cue && <div className="sub" style={{ marginTop: 6 }}>{t('Cue on this frame', 'এই ফ্রেমের নির্দেশনা')}: {lx(f.cue)}</div>}
        </div>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <button className="btn" disabled={busy} onClick={() => save()}>{t('Save', 'সেভ')}</button>
        {data?.reviewedAt ? <button className="btn ghost" onClick={() => review(false)}>{t('Remove review', 'যাচাই সরান')}</button> : <button className="btn ghost" onClick={() => review(true)}><CheckCircle2 size={14} /> {t('Mark reviewed', 'যাচাই করা হয়েছে')}</button>}
        <span className="sub">{data?.reviewedAt ? `${t('Reviewed', 'যাচাই')}: ${when(data.reviewedAt)}` : t('Not reviewed yet', 'এখনো যাচাই হয়নি')}</span>
      </div>
    </Drawer>
  );
}
