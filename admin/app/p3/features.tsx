'use client';

import { AlertTriangle, ChevronDown, ChevronRight, Eye, History, Power, RotateCcw, Search, ShieldCheck, Undo2, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, LANG, StatusPill, lx, t, useLoad, when } from '@/lib/ui';

type Row = {
  key: string; parentKey: string | null; level: string; nameEn: string; nameBn: string; description: string; phase: number; state: string; tier: string; rolloutPercent: number;
  targeting: any; schedule: any; offBehavior: string; isCore: boolean; killSwitch: boolean; dependsOn: string[]; testers: string[]; seeing: number; dependents: string[]; updatedAt: string; reason?: string;
};
const name = (r: Row) => (LANG === 'bn' ? r.nameBn : r.nameEn) ?? r.key;
const STATE_CLS: Record<string, string> = { ON: 'ok', OFF: 'bad', BETA: 'info', INTERNAL: 'warn' };
const csv = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

function Pill({ r }: { r: Row }) {
  if (r.killSwitch) return <span className="pill bad"><Zap size={12} /> {t('Killed', 'কিল')}</span>;
  return <span className={`pill ${STATE_CLS[r.state] ?? ''}`}>{r.state}</span>;
}

/** /admin/features — the Feature Control Center (Phase 3 Part 2.5). */
export function FeaturesPage({ me, toast }: { me: { role: string }; toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<{ rows: Row[]; approvals: any[]; presets: any[]; sampled: number }>('/admin/features');
  const [q, setQ] = useState(''); const [open, setOpen] = useState<Record<string, boolean>>({}); const [edit, setEdit] = useState<Row | null>(null);
  const [phase, setPhase] = useState(0); const [preview, setPreview] = useState(false); const [kill, setKill] = useState(false);
  const rows = data?.rows ?? [];
  const byParent = useMemo(() => { const m: Record<string, Row[]> = {}; for (const r of rows) (m[r.parentKey ?? ''] ??= []).push(r); return m; }, [rows]);
  const hit = (r: Row) => (!q || `${r.key} ${r.nameEn} ${r.nameBn}`.toLowerCase().includes(q.toLowerCase())) && (!phase || r.phase === phase);
  const subtreeHit = (r: Row): boolean => hit(r) || (byParent[r.key] ?? []).some(subtreeHit);
  const isSuper = me.role === 'SUPER_ADMIN';

  const toggle = async (r: Row) => {
    const next = r.state === 'OFF' ? 'ON' : 'OFF';
    let warn = '';
    if (next === 'OFF') { const { hides } = await api<{ hides: string[] }>(`/admin/features/impact/${encodeURIComponent(r.key)}`); if (hides.length) warn = `\n\n${t('Turning this off also hides', 'এটি বন্ধ করলে আরও লুকাবে')}: ${hides.slice(0, 25).join(', ')}${hides.length > 25 ? ` +${hides.length - 25}` : ''}`; }
    const reason = prompt(`${name(r)} → ${next}${warn}\n\n${t('Reason for this change', 'পরিবর্তনের কারণ')}:`);
    if (!reason) return;
    try { const res = await api<any>(`/admin/features/${encodeURIComponent(r.key)}`, 'POST', { state: next, reason }); toast(res.pending ? t('Sent for a second super admin to approve', 'দ্বিতীয় সুপার অ্যাডমিনের অনুমোদনে পাঠানো হয়েছে') : t('Saved. Users see it within a minute.', 'সংরক্ষিত। এক মিনিটের মধ্যে ব্যবহারকারীরা দেখবেন।')); reload(); } catch (e: any) { toast(e.message); }
  };
  const decide = async (id: string, d: string) => { try { await api(`/admin/features/approvals/${id}/${d}`, 'POST', {}); toast(t('Done', 'সম্পন্ন')); reload(); } catch (e: any) { toast(e.message); } };
  const applyPreset = async (p: any) => {
    const reason = prompt(`${t('Apply preset', 'প্রিসেট প্রয়োগ')} "${lx(p.name)}"? ${t('Reason', 'কারণ')}:`); if (!reason) return;
    try { const r = await api<any>(`/admin/features/presets/${p.id}/apply`, 'POST', { reason }); toast(`${r.changed} ${t('switches changed', 'সুইচ বদলেছে')}`); reload(); } catch (e: any) { toast(e.message); }
  };

  const Tree = ({ parent, depth }: { parent: string; depth: number }) => (
    <>{(byParent[parent] ?? []).filter(subtreeHit).map((r) => {
      const kids = (byParent[r.key] ?? []).length; const isOpen = open[r.key] ?? (!!q || depth === 0 && false);
      return (
        <div key={r.key}>
          <div className="frow" style={{ paddingLeft: 10 + depth * 22 }}>
            <button className="btn ghost sm" style={{ visibility: kids ? 'visible' : 'hidden', padding: 2 }} onClick={() => setOpen({ ...open, [r.key]: !isOpen })}>{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
            <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => setEdit(r)}>
              <b>{name(r)}</b> {r.isCore && <span className="pill warn">{t('core', 'মূল')}</span>} {r.phase === 3 && <span className="pill info">P3</span>}
              <div className="sub" style={{ fontSize: 12 }}>{r.key}{kids ? ` · ${kids} ${t('inside', 'ভেতরে')}` : ''}</div>
            </div>
            {r.tier !== 'ALL' && <span className="pill">{r.tier.replace('_', ' ').toLowerCase()}</span>}
            {r.rolloutPercent < 100 && <span className="pill info">{r.rolloutPercent}%</span>}
            {r.schedule && (r.schedule.from || r.schedule.festival) && <span className="pill">{t('scheduled', 'নির্ধারিত')}</span>}
            <span className="sub" title={t('Users currently seeing it', 'এখন যারা দেখছেন')} style={{ width: 54, textAlign: 'right' }}><Eye size={12} /> {r.seeing}</span>
            <Pill r={r} />
            <button className={`switch ${r.state !== 'OFF' && !r.killSwitch ? 'on' : ''}`} onClick={() => toggle(r)} aria-label={t('Toggle', 'চালু/বন্ধ')}><i /></button>
          </div>
          {isOpen && <Tree parent={r.key} depth={depth + 1} />}
        </div>
      );
    })}</>
  );

  return (
    <>
      <Header title={t('Feature Control Center', 'ফিচার নিয়ন্ত্রণ কেন্দ্র')} sub={t('Every area, module and feature of DayScore. Changes reach phones within a minute; nothing is deleted.', 'DayScore-এর প্রতিটি অংশ ও ফিচার। পরিবর্তন এক মিনিটে ফোনে পৌঁছায়; কোনো ডেটা মোছে না।')}>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn soft" onClick={() => setPreview(true)}><Eye size={16} /> {t('Preview as user', 'ব্যবহারকারী হিসেবে দেখুন')}</button>
          {isSuper && <button className="btn danger" onClick={() => setKill(true)}><Zap size={16} /> {t('Emergency kill', 'জরুরি বন্ধ')}</button>}
        </div>
      </Header>
      {error && <div className="err">{error}</div>}
      {!!data?.approvals.length && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'var(--warn, #e0a100)' }}>
          <h2><ShieldCheck size={18} /> {t('Waiting for a second super admin', 'দ্বিতীয় সুপার অ্যাডমিনের অপেক্ষায়')}</h2>
          {data.approvals.map((a) => (
            <div key={a.id} className="row spread" style={{ padding: '6px 0' }}>
              <span><b>{a.key}</b> → {JSON.stringify(a.change)} <span className="sub">· {a.reason} · {when(a.createdAt)}</span></span>
              {isSuper && <span className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => decide(a.id, 'approve')}>{t('Approve', 'অনুমোদন')}</button><button className="btn ghost sm" onClick={() => decide(a.id, 'reject')}>{t('Reject', 'বাতিল')}</button></span>}
            </div>
          ))}
        </div>
      )}
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>{t('Presets', 'প্রিসেট')}</h2>
        <div className="chips">{data?.presets.map((p) => (<button key={p.id} className="chip" disabled={!isSuper} onClick={() => applyPreset(p)} title={lx(p.description)}>{p.id.startsWith('undo-') ? <Undo2 size={13} /> : <Power size={13} />} {lx(p.name)}</button>))}</div>
        {!isSuper && <div className="sub">{t('Only a super admin applies presets.', 'শুধু সুপার অ্যাডমিন প্রিসেট প্রয়োগ করেন।')}</div>}
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 12 }}>
        <div className="search" style={{ flex: 1 }}><Search size={16} /><input className="input" placeholder={t('Search keys and names…', 'কী বা নাম খুঁজুন…')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="chips" style={{ margin: 0 }}>{[0, 1, 2, 3].map((p) => (<button key={p} className={`chip ${phase === p ? 'on' : ''}`} onClick={() => setPhase(p)}>{p ? `${t('Phase', 'ফেজ')} ${p}` : t('All', 'সব')}</button>))}</div>
      </div>
      <div className="card ftree">
        {!data && <div className="sub">{t('Loading…', 'লোড হচ্ছে…')}</div>}
        {data && <Tree parent="" depth={0} />}
        {data && <div className="sub" style={{ marginTop: 10 }}>{rows.length} {t('switches', 'সুইচ')} · {rows.filter((r) => r.state === 'ON' && !r.killSwitch).length} {t('on', 'চালু')} · {t('user counts from the', 'ব্যবহারকারী গণনা')} {data.sampled} {t('most recent users', 'সাম্প্রতিক ব্যবহারকারী থেকে')}</div>}
      </div>
      {edit && <Editor row={edit} isSuper={isSuper} toast={toast} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      {preview && <Preview rows={rows} onClose={() => setPreview(false)} />}
      {kill && <Kill rows={rows} toast={toast} onClose={() => setKill(false)} onDone={() => { setKill(false); reload(); }} />}
    </>
  );
}

function Editor({ row, isSuper, toast, onClose, onSaved }: { row: Row; isSuper: boolean; toast: (s: string) => void; onClose: () => void; onSaved: () => void }) {
  const tg = row.targeting ?? {}; const sc = row.schedule ?? {};
  const [f, setF] = useState({
    state: row.state, tier: row.tier, rolloutPercent: row.rolloutPercent, offBehavior: row.offBehavior, testers: row.testers.join(', '),
    platforms: (tg.platforms ?? []).join(', '), countries: (tg.countries ?? []).join(', '), personas: (tg.personas ?? []).join(', '), religions: (tg.religions ?? []).join(', '),
    ageBands: (tg.ageBands ?? []).join(', '), languages: (tg.languages ?? []).join(', '), minAppVersion: tg.minAppVersion ?? '',
    from: sc.from ?? '', to: sc.to ?? '', mode: sc.mode ?? 'ON_DURING', festival: sc.festival ?? '', days: sc.days ?? '', reason: '',
  });
  const audit = useLoad<any[]>(`/admin/features/audit?key=${encodeURIComponent(row.key)}`);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => {
    if (f.reason.trim().length < 3) return toast(t('Write a reason', 'কারণ লিখুন'));
    const targeting = Object.fromEntries(Object.entries({ platforms: csv(f.platforms), countries: csv(f.countries), personas: csv(f.personas), religions: csv(f.religions), ageBands: csv(f.ageBands), languages: csv(f.languages) }).filter(([, v]) => v.length));
    if (f.minAppVersion) (targeting as any).minAppVersion = f.minAppVersion;
    const schedule = f.from || f.to || f.festival ? { from: f.from || undefined, to: f.to || undefined, mode: f.mode, festival: f.festival || undefined, days: f.days ? Number(f.days) : undefined } : null;
    try {
      const r = await api<any>(`/admin/features/${encodeURIComponent(row.key)}`, 'POST', { state: f.state, tier: f.tier, rolloutPercent: Number(f.rolloutPercent), offBehavior: f.offBehavior, testers: csv(f.testers), targeting: Object.keys(targeting).length ? targeting : null, schedule, reason: f.reason });
      toast(r.pending ? t('Sent for approval', 'অনুমোদনে পাঠানো হয়েছে') : t('Saved', 'সংরক্ষিত')); onSaved();
    } catch (e: any) { toast(e.message); }
  };
  const rollback = async (a: any) => {
    const reason = prompt(t('Roll back to this earlier state? Reason:', 'আগের অবস্থায় ফেরাবেন? কারণ:')); if (!reason) return;
    try { await api(`/admin/features/${encodeURIComponent(row.key)}/rollback/${a.id}`, 'POST', { reason }); toast(t('Rolled back', 'ফেরানো হয়েছে')); onSaved(); } catch (e: any) { toast(e.message); }
  };
  const unkill = async () => {
    const reason = prompt(t('Release the kill switch? Reason:', 'কিল সুইচ তুলে নেবেন? কারণ:')); if (!reason) return;
    try { await api(`/admin/features/${encodeURIComponent(row.key)}/kill`, 'POST', { on: false, reason }); toast(t('Kill switch released', 'কিল সুইচ তোলা হয়েছে')); onSaved(); } catch (e: any) { toast(e.message); }
  };
  const field = (k: string, label: [string, string], ph = '') => (<label className="f"><span>{t(label[0], label[1])}</span><input className="input" value={(f as any)[k]} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></label>);
  const sel = (k: string, label: [string, string], opts: string[]) => (<label className="f"><span>{t(label[0], label[1])}</span><select className="input" value={(f as any)[k]} onChange={(e) => set(k, e.target.value)}>{opts.map((o) => <option key={o}>{o}</option>)}</select></label>);
  return (
    <Drawer title={name(row)} onClose={onClose}>
      <div className="sub" style={{ marginBottom: 10 }}>{row.key} · {row.description}</div>
      {row.isCore && <div className="note warn"><b>{t('Core switch', 'মূল সুইচ')}</b><span className="sub">{t('Anything but ON for everyone needs a second super admin.', 'সবার জন্য চালু ছাড়া অন্য কিছু করতে দ্বিতীয় সুপার অ্যাডমিন লাগবে।')}</span></div>}
      {row.killSwitch && <div className="note bad"><b>{t('Kill switch engaged', 'কিল সুইচ চালু')}</b>{isSuper && <button className="btn sm" onClick={unkill}>{t('Release', 'তুলে নিন')}</button>}</div>}
      {!!row.dependents.length && <div className="note info"><span className="sub">{t('Needed by', 'যাদের এটি লাগে')}: {row.dependents.join(', ')}</span></div>}
      <div className="grid g2">
        {sel('state', ['State', 'অবস্থা'], ['ON', 'OFF', 'BETA', 'INTERNAL'])}
        {sel('tier', ['Who gets it', 'কারা পাবেন'], ['ALL', 'PREMIUM_ONLY', 'FAMILY_PLAN', 'B2B_ONLY'])}
        <label className="f"><span>{t('Rollout', 'রোলআউট')} · {f.rolloutPercent}%</span><input type="range" min={0} max={100} value={f.rolloutPercent} onChange={(e) => set('rolloutPercent', Number(e.target.value))} /></label>
        {sel('offBehavior', ['When off', 'বন্ধ থাকলে'], ['HIDE', 'SHOW_COMING_SOON', 'READ_ONLY'])}
      </div>
      {field('testers', ['Beta testers (user ids or emails)', 'বেটা টেস্টার (আইডি বা ইমেইল)'], 'demo@dayscore.app')}
      <h3 style={{ margin: '14px 0 6px' }}>{t('Targeting', 'লক্ষ্য')}</h3>
      <div className="grid g2">
        {field('platforms', ['Platforms', 'প্ল্যাটফর্ম'], 'android, ios, web')}{field('countries', ['Countries', 'দেশ'], 'BD')}
        {field('minAppVersion', ['Min app version', 'ন্যূনতম অ্যাপ ভার্সন'], '1.3.0')}{field('languages', ['Languages', 'ভাষা'], 'bn, en')}
        {field('religions', ['Religion setting', 'ধর্ম'], 'ISLAM')}{field('personas', ['Personas', 'পারসোনা'], 'STUDENT')}
        {field('ageBands', ['Age bands', 'বয়স'], 'UNDER_18, 18_29')}
      </div>
      <h3 style={{ margin: '14px 0 6px' }}>{t('Schedule', 'সময়সূচি')}</h3>
      <div className="grid g2">
        <label className="f"><span>{t('From', 'শুরু')}</span><input className="input" type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="f"><span>{t('To', 'শেষ')}</span><input className="input" type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
        {sel('mode', ['During the window', 'এই সময়ে'], ['ON_DURING', 'OFF_DURING'])}
        {field('festival', ['Or follow a festival (id)', 'অথবা উৎসব (আইডি)'], 'ramadan')}
      </div>
      <label className="f"><span>{t('Reason (required)', 'কারণ (আবশ্যক)')}</span><input className="input" value={f.reason} onChange={(e) => set('reason', e.target.value)} /></label>
      <button className="btn" style={{ width: '100%' }} onClick={save}>{t('Save change', 'পরিবর্তন সংরক্ষণ')}</button>
      <h3 style={{ margin: '18px 0 6px' }}><History size={16} /> {t('History', 'ইতিহাস')}</h3>
      {audit.data?.length === 0 && <div className="sub">{t('No changes yet.', 'এখনো পরিবর্তন নেই।')}</div>}
      {audit.data?.map((a) => (
        <div key={a.id} className="row spread" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
          <span><StatusPill v={a.action} /> <span className="sub">{when(a.createdAt)} · {a.reason}</span><div className="sub" style={{ fontSize: 12 }}>{a.before?.state ?? '—'} → {a.after?.state ?? '—'}{a.after?.killSwitch ? ' (kill)' : ''}</div></span>
          {a.before && <button className="btn ghost sm" onClick={() => rollback(a)} title={t('Roll back to before this change', 'এই পরিবর্তনের আগে ফেরান')}><RotateCcw size={14} /></button>}
        </div>
      ))}
    </Drawer>
  );
}

function Preview({ rows, onClose }: { rows: Row[]; onClose: () => void }) {
  const [who, setWho] = useState('demo@dayscore.app'); const [platform, setPlatform] = useState('android'); const [res, setRes] = useState<any>(null); const [err, setErr] = useState('');
  const load = async () => { setErr(''); try { setRes(await api(`/admin/features/preview?user=${encodeURIComponent(who)}&platform=${platform}`)); } catch (e: any) { setErr(e.message); } };
  const off = res ? rows.filter((r) => res.features[r.key] !== 'ON') : [];
  const areas = rows.filter((r) => r.level === 'AREA');
  return (
    <Drawer title={t('Preview as user', 'ব্যবহারকারী হিসেবে দেখুন')} onClose={onClose}>
      <div className="row" style={{ gap: 8 }}>
        <input className="input" value={who} onChange={(e) => setWho(e.target.value)} placeholder="email or id" />
        <select className="input" style={{ width: 110 }} value={platform} onChange={(e) => setPlatform(e.target.value)}><option>android</option><option>ios</option><option>web</option></select>
        <button className="btn" onClick={load}>{t('Show', 'দেখুন')}</button>
      </div>
      {err && <div className="err">{err}</div>}
      {res && (<>
        <p><b>{res.user.name}</b> <span className="sub">{res.user.email}</span></p>
        <h3>{t('Areas in their app', 'তাদের অ্যাপের অংশ')}</h3>
        <div className="chips">{areas.map((a) => <span key={a.key} className={`chip ${res.features[a.key] === 'ON' ? 'on' : ''}`}>{name(a)}</span>)}</div>
        <h3>{off.length} {t('switches hidden or limited for them', 'টি সুইচ তাদের জন্য বন্ধ বা সীমিত')}</h3>
        {off.map((r) => (<div key={r.key} className="row spread" style={{ padding: '4px 0' }}><span>{name(r)} <span className="sub">{r.key}</span></span><span className="pill">{res.features[r.key]}</span></div>))}
      </>)}
    </Drawer>
  );
}

function Kill({ rows, toast, onClose, onDone }: { rows: Row[]; toast: (s: string) => void; onClose: () => void; onDone: () => void }) {
  const [key, setKey] = useState(''); const [reason, setReason] = useState('');
  const go = async () => {
    if (!rows.some((r) => r.key === key)) return toast(t('Pick a key from the list', 'তালিকা থেকে কী বাছুন'));
    if (!confirm(`${t('Turn OFF for every user and platform now', 'এখনই সবার জন্য বন্ধ করবেন')}: ${key}?`)) return;
    try { await api(`/admin/features/${encodeURIComponent(key)}/kill`, 'POST', { reason }); toast(t('Killed. Logged with your reason.', 'বন্ধ হয়েছে। কারণসহ লগ হয়েছে।')); onDone(); } catch (e: any) { toast(e.message); }
  };
  return (
    <Drawer title={t('Emergency kill switch', 'জরুরি কিল সুইচ')} onClose={onClose}>
      <div className="note bad"><AlertTriangle size={16} /> <span className="sub">{t('Instant OFF for every user and platform, ignoring targeting. Use for incidents.', 'টার্গেটিং উপেক্ষা করে সবার জন্য সঙ্গে সঙ্গে বন্ধ। ঘটনার সময় ব্যবহার করুন।')}</span></div>
      <label className="f"><span>{t('Feature key', 'ফিচার কী')}</span><input className="input" list="fkeys" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      <datalist id="fkeys">{rows.map((r) => <option key={r.key} value={r.key}>{name(r)}</option>)}</datalist>
      <label className="f"><span>{t('Reason', 'কারণ')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <button className="btn danger" style={{ width: '100%' }} onClick={go}><Zap size={16} /> {t('Kill now', 'এখনই বন্ধ')}</button>
    </Drawer>
  );
}
