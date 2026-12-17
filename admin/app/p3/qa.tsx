'use client';

import { Check, Clock, Download, FlaskConical, Link2, Play, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { API_BASE, api, apiBinary } from '@/lib/api';
import { Header, StatusPill, t, useLoad, when } from '@/lib/ui';

/**
 * QA & Verify center (Phase 4 M40). Requirements board from docs/gap.json with the owner's own PASS/FAIL marks, test tools
 * (time travel, simulate days, run jobs now, test premium, test world), build and content checks, and live rule tests.
 * Time travel, simulate and premium only work on test accounts (@test.dayscore.app or the QA tester role).
 */
export function QaPage({ toast }: { toast: (s: string) => void }) {
  const [tab, setTab] = useState('req');
  const tabs: [string, string, string][] = [['req', 'Requirements', 'প্রয়োজনীয়তা'], ['tools', 'Test tools', 'টেস্ট টুল'], ['build', 'Build and content', 'বিল্ড ও কনটেন্ট'], ['tests', 'Rule tests', 'নিয়মের টেস্ট'], ['personas', 'Five personas', 'পাঁচ ব্যক্তি'], ['runs', 'Run log', 'রান লগ']];
  return (
    <>
      <Header title={t('QA and verify', 'QA ও যাচাই')} sub={t('Check every requirement on a real phone, mark it, and use the tools to fast-forward days.', 'প্রতিটি প্রয়োজনীয়তা আসল ফোনে যাচাই করুন, চিহ্ন দিন, আর টুল দিয়ে দিন এগিয়ে নিন।')} />
      <div className="chips">{tabs.map(([k, en, bn]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t(en, bn)}</button>)}</div>
      <div style={{ marginTop: 16 }}>
        {tab === 'req' && <Requirements toast={toast} />}
        {tab === 'tools' && <Tools toast={toast} />}
        {tab === 'build' && <Build />}
        {tab === 'tests' && <Tests />}
        {tab === 'personas' && <Personas toast={toast} />}
        {tab === 'runs' && <Runs />}
      </div>
    </>
  );
}

const STATUS = ['DONE', 'PARTIAL', 'MISSING', 'BROKEN', 'NOT_APPLICABLE'];
const MARKS = ['PASS', 'FAIL', 'PARTIAL', 'SKIP', 'NONE'];

function Requirements({ toast }: { toast: (s: string) => void }) {
  const [status, setStatus] = useState('');
  const [phase, setPhase] = useState('');
  const [q, setQ] = useState('');
  const qs = new URLSearchParams({ ...(status ? { status } : {}), ...(phase ? { phase } : {}), ...(q ? { q } : {}) }).toString();
  const { data, error, reload } = useLoad<any>(`/admin/qa/requirements${qs ? `?${qs}` : ''}`);
  const mark = async (id: string, m: string, comment?: string) => { try { await api(`/admin/qa/requirements/${encodeURIComponent(id)}`, 'PUT', { mark: m, comment }); reload(); } catch (e: any) { toast(e.message); } };
  const csv = async () => {
    const r = await apiBinary('/admin/qa/requirements.csv', 'GET');
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a'); a.href = url; a.download = 'dayscore-requirements.csv'; a.click(); URL.revokeObjectURL(url);
  };
  if (error) return <div className="err">{error}</div>;
  if (!data) return <div className="sub">{t('Loading…', 'লোড হচ্ছে…')}</div>;
  const marked = data.items.filter((x: any) => x.owner && x.owner.mark !== 'NONE').length;
  return (
    <>
      <div className="grid g4">
        {[['all', 'All', 'সব'], ...STATUS.map((s) => [s, s, s])].map(([k, en, bn]) => (
          <div key={k} className="card stat" style={{ cursor: 'pointer', outline: status === (k === 'all' ? '' : k) ? '2px solid var(--accent)' : undefined }} onClick={() => setStatus(k === 'all' ? '' : k)}>
            <span className="sub">{k === 'all' ? t(en, bn) : <StatusPill v={k} />}</span><b>{data.totals[k]}</b>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <select className="input" style={{ width: 140 }} value={phase} onChange={(e) => setPhase(e.target.value)}>
          <option value="">{t('All phases', 'সব ধাপ')}</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{t(`Phase ${p}`, `ধাপ ${p}`)}</option>)}
        </select>
        <input className="input" style={{ width: 240 }} placeholder={t('Search id or text', 'আইডি বা লেখা খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="sub">{t(`${marked} marked by you · audit ${when(data.generatedAt)}`, `আপনি ${marked}টি চিহ্নিত করেছেন · অডিট ${when(data.generatedAt)}`)}</span>
        <button className="btn soft sm" onClick={csv}><Download size={14} /> CSV</button>
      </div>
      <div className="tablewrap" style={{ marginTop: 12 }}><table>
        <thead><tr><th>ID</th><th>{t('Requirement', 'প্রয়োজনীয়তা')}</th><th>{t('Audit', 'অডিট')}</th><th>{t('How to check', 'কীভাবে যাচাই')}</th><th>{t('Your mark', 'আপনার চিহ্ন')}</th></tr></thead>
        <tbody>{data.items.map((x: any) => (
          <tr key={x.id}>
            <td style={{ whiteSpace: 'nowrap' }}><b>{x.id}</b><div className="muted">{x.area}</div></td>
            <td>{x.req}{x.evidence && <div className="muted" style={{ fontSize: 12 }}>{x.evidence}</div>}</td>
            <td><StatusPill v={x.status} />{x.fixMilestone && <div className="muted">{x.fixMilestone}</div>}</td>
            <td className="muted" style={{ fontSize: 12, maxWidth: 280 }}>{x.howVerified}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <select className="input" style={{ width: 110 }} value={x.owner?.mark ?? 'NONE'} onChange={(e) => mark(x.id, e.target.value, x.owner?.comment)}>
                {MARKS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>{' '}
              <button className="btn soft sm" title={x.owner?.comment || t('Comment', 'মন্তব্য')} onClick={() => { const c = prompt(t('Comment', 'মন্তব্য'), x.owner?.comment ?? ''); if (c != null) mark(x.id, x.owner?.mark ?? 'NONE', c); }}>✎</button>
              {x.owner?.comment && <div className="muted" style={{ fontSize: 12, maxWidth: 200, whiteSpace: 'normal' }}>{x.owner.comment}</div>}
            </td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

function Tools({ toast }: { toast: (s: string) => void }) {
  const testers = useLoad<any[]>('/admin/qa/testers');
  const [user, setUser] = useState('');
  const [days, setDays] = useState(1);
  const [pattern, setPattern] = useState('good');
  const [busy, setBusy] = useState('');
  const [out, setOut] = useState<any>(null);
  const run = async (k: string, path: string, body: any) => {
    setBusy(k);
    try { const r = await api(path, 'POST', body); setOut(r); toast(t('Done', 'সম্পন্ন')); testers.reload(); } catch (e: any) { toast(e.message); }
    setBusy('');
  };
  const list = testers.data ?? [];
  return (
    <div className="grid g2">
      <div className="card">
        <h2>{t('Test account', 'টেস্ট অ্যাকাউন্ট')}</h2>
        <select className="input" value={user} onChange={(e) => setUser(e.target.value)}>
          <option value="">{t('Pick a test account', 'একটি টেস্ট অ্যাকাউন্ট বাছুন')}</option>
          {list.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email} · {u.plan}{u.qaDayOffset ? ` · +${u.qaDayOffset}d` : ''}</option>)}
        </select>
        {!list.length && <p className="sub">{t('No test accounts yet. Make the test world first.', 'এখনো টেস্ট অ্যাকাউন্ট নেই। আগে টেস্ট ওয়ার্ল্ড বানান।')}</p>}
        <div className="row" style={{ marginTop: 12 }}>
          <label className="f" style={{ width: 120 }}><span>{t('Days', 'দিন')}</span><input className="input" type="number" min={-30} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
          <label className="f" style={{ width: 140 }}><span>{t('Pattern', 'ধরন')}</span>
            <select className="input" value={pattern} onChange={(e) => setPattern(e.target.value)}>{['good', 'mixed', 'lazy', 'none'].map((p) => <option key={p}>{p}</option>)}</select></label>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn sm" disabled={!user || !!busy} onClick={() => run('tt', '/admin/qa/time-travel', { userId: user, days })}><Clock size={14} /> {t('Move this account’s day', 'এই অ্যাকাউন্টের দিন সরান')}</button>
          <button className="btn sm" disabled={!user || !!busy} onClick={() => run('sim', '/admin/qa/simulate', { userId: user, days: Math.max(1, days), pattern })}><Play size={14} /> {t('Simulate days', 'দিন সিমুলেট')}</button>
          <button className="btn soft sm" disabled={!user || !!busy} onClick={() => run('prem', '/admin/qa/premium', { userId: user, days: Math.max(0, days) })}>{t('Test premium for N days (0 = off)', 'N দিনের টেস্ট প্রিমিয়াম (০ = বন্ধ)')}</button>
        </div>
        <p className="sub">{t('Time travel shifts “today” for that account only. Simulate fills past days with ticks so streaks, milestones and badges can be checked.', 'টাইম ট্রাভেল শুধু ওই অ্যাকাউন্টের “আজ” সরায়। সিমুলেট আগের দিনে টিক বসায়, যাতে স্ট্রিক, মাইলস্টোন ও ব্যাজ যাচাই করা যায়।')}</p>
      </div>
      <div className="card">
        <h2>{t('Run now', 'এখনই চালান')}</h2>
        {[['friend-examples', 'Friend examples (evening)', 'বন্ধুর উদাহরণ (সন্ধ্যা)'], ['check-links', 'Check video links', 'ভিডিও লিংক যাচাই'], ['recompute-today', 'Recompute today’s scores', 'আজকের স্কোর আবার হিসাব']].map(([k, en, bn]) => (
          <div key={k} className="row spread" style={{ marginTop: 8 }}><span>{t(en, bn)}</span><button className="btn soft sm" disabled={!!busy} onClick={() => run(k, `/admin/qa/jobs/${k}`, {})}><RefreshCw size={14} /></button></div>
        ))}
        <h2 style={{ marginTop: 20 }}>{t('Test world', 'টেস্ট ওয়ার্ল্ড')}</h2>
        <p className="sub">{t('8 test users (qa1…qa8@test.dayscore.app), 2 circles with plans, a buddy pair, a family and 30 days of history. Safe to run again.', '৮ জন টেস্ট ব্যবহারকারী, ২টি সার্কেল, একটি বাডি জুটি, একটি পরিবার ও ৩০ দিনের ইতিহাস। আবার চালানো নিরাপদ।')}</p>
        <button className="btn sm" disabled={!!busy} onClick={() => run('world', '/admin/qa/seed-world', {})}><FlaskConical size={14} /> {busy === 'world' ? t('Working…', 'চলছে…') : t('Make test world', 'টেস্ট ওয়ার্ল্ড বানান')}</button>
      </div>
      {out && <div className="card" style={{ gridColumn: '1 / -1' }}><h2>{t('Result', 'ফলাফল')}</h2><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, maxHeight: 300, overflow: 'auto' }}>{JSON.stringify(out, null, 2)}</pre></div>}
    </div>
  );
}

function Build() {
  const b = useLoad<any>('/admin/qa/build');
  const c = useLoad<any>('/admin/qa/content');
  return (
    <div className="grid g2">
      <div className="card">
        <h2>{t('Content packs', 'কনটেন্ট প্যাক')}</h2>
        <div className="tablewrap"><table><thead><tr><th>{t('Pack', 'প্যাক')}</th><th>{t('Have', 'আছে')}</th><th>{t('Minimum', 'ন্যূনতম')}</th><th /></tr></thead>
          <tbody>{(c.data?.packs ?? []).map((p: any) => <tr key={p.name}><td>{p.name}<div className="muted">{p.req}</div></td><td>{p.have}</td><td>{p.min}</td><td>{p.ok ? <Check size={16} color="#2F7A52" /> : <X size={16} color="#C0392B" />}</td></tr>)}</tbody></table></div>
      </div>
      <div className="card">
        <h2>{t('Build', 'বিল্ড')}</h2>
        {b.data && <>
          <div className="note ok"><b>API {b.data.api}{b.data.commit ? ` · ${String(b.data.commit).slice(0, 7)}` : ''}</b><span className="sub">{b.data.env} · Node {b.data.node} · {t('started', 'চালু')} {when(b.data.startedAt)}</span></div>
          <div className={`note ${b.data.schema.ok ? 'ok' : 'bad'}`}><b>{t('Database', 'ডেটাবেস')}: {b.data.schema.applied}/{b.data.schema.migrations} {t('migrations', 'মাইগ্রেশন')}</b>{b.data.schema.pending?.length > 0 && <span className="sub">{t('Pending', 'বাকি')}: {b.data.schema.pending.join(', ')}</span>}</div>
          <div className="note info"><b>{t('App', 'অ্যাপ')}: {b.data.app?.version ?? '—'}</b><span className="sub">{b.data.app?.builtAt ? when(b.data.app.builtAt) : t('No app build recorded', 'অ্যাপ বিল্ডের তথ্য নেই')}</span></div>
        </>}
      </div>
    </div>
  );
}

function Tests() {
  const { data, error, reload } = useLoad<any>('/admin/qa/tests');
  if (error) return <div className="err">{error}</div>;
  if (!data) return <div className="sub">{t('Running…', 'চলছে…')}</div>;
  return (
    <div className="card">
      <div className="row spread"><h2>{t(`${data.passed} of ${data.total} passed`, `${data.total}টির মধ্যে ${data.passed}টি পাস`)}</h2><button className="btn soft sm" onClick={reload}><RefreshCw size={14} /> {t('Run again', 'আবার চালান')}</button></div>
      <div className="tablewrap"><table><tbody>{data.tests.map((x: any, i: number) => (
        <tr key={i}><td style={{ width: 70 }}><b>{x.req}</b></td><td>{x.name}{x.detail && <div className="muted">{x.detail}</div>}</td><td>{x.ok ? <span className="pill ok">PASS</span> : <span className="pill bad">FAIL</span>}</td></tr>
      ))}</tbody></table></div>
    </div>
  );
}

/** M52: a simulated month for five kinds of people. Each run rebuilds the five test accounts and checks what each one gets. */
function Personas({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/qa/personas');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<any>(null);
  if (error) return <div className="err">{error}</div>;
  if (!data) return <div className="sub">{t('Loading…', 'লোড হচ্ছে…')}</div>;
  const result: any[] | null = fresh?.personas ?? (data.last?.timeline?.length ? data.last.timeline : null);
  const run = async () => {
    setBusy(true);
    try { const r = await api('/admin/qa/personas/run', 'POST', {}); setFresh(r); toast(r.ok ? t('All personas passed', 'সব ব্যক্তি পাস করেছে') : t('Some checks failed', 'কিছু যাচাই ব্যর্থ')); reload(); } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  return (
    <>
      <div className="card">
        <div className="row spread">
          <div><h2>{t('A simulated month for five personas', 'পাঁচ ব্যক্তির এক মাসের সিমুলেশন')}</h2>
            <div className="sub">{t('Office worker with high blood pressure, homemaker with two children, pregnant woman, student, retired person with diabetes. The run rebuilds these five test accounts, fills 30 days, and checks that each gets their own modules, rules and content. Sign in to the app as any of them with the test password.', 'প্রেসারসহ অফিসকর্মী, দুই সন্তানের গৃহিণী, গর্ভবতী নারী, ছাত্র, ডায়াবেটিসসহ অবসরপ্রাপ্ত। রান দিলে এই পাঁচটি টেস্ট অ্যাকাউন্ট নতুন করে তৈরি হয়, ৩০ দিন ভরা হয়, আর প্রত্যেকে নিজের মডিউল, নিয়ম ও কনটেন্ট পাচ্ছে কি না যাচাই হয়। টেস্ট পাসওয়ার্ড দিয়ে যেকোনোটিতে অ্যাপে সাইন ইন করা যায়।')}</div></div>
          <button className="btn sm" disabled={busy} onClick={run}><Play size={14} /> {busy ? t('Running…', 'চলছে…') : t('Run the month', 'মাসটি চালান')}</button>
        </div>
        {data.last && <div className="muted" style={{ marginTop: 8 }}>{t('Last run', 'শেষ রান')}: {when(data.last.at)} · {data.last.ok ? 'PASS' : 'FAIL'}</div>}
      </div>
      {(result ?? data.personas).map((p: any) => (
        <div className="card" key={p.slug} style={{ marginTop: 12 }}>
          <div className="row spread"><div><b>{p.label}</b><div className="muted">{p.email}</div></div>
            {p.checks ? (p.ok ? <span className="pill ok">PASS</span> : <span className="pill bad">FAIL</span>) : <span className="pill">{t('Not run yet', 'এখনো চালানো হয়নি')}</span>}</div>
          {p.month && <div className="sub" style={{ marginTop: 6 }}>{t(`${p.month.withPlan} of ${p.month.days} days had a plan · average score ${p.month.avgScore}`, `${p.month.days} দিনের ${p.month.withPlan} দিনে প্ল্যান ছিল · গড় স্কোর ${p.month.avgScore}`)}</div>}
          {p.checks && <div className="tablewrap"><table><tbody>{p.checks.map((c: any, i: number) => (
            <tr key={i}><td>{c.name}{!c.ok && c.got !== undefined && <div className="muted">{JSON.stringify(c.got)}</div>}</td><td style={{ width: 70 }}>{c.ok ? <span className="pill ok">PASS</span> : <span className="pill bad">FAIL</span>}</td></tr>
          ))}</tbody></table></div>}
        </div>
      ))}
    </>
  );
}

function Runs() {
  const { data } = useLoad<any[]>('/admin/qa/runs');
  return (
    <div className="tablewrap"><table>
      <thead><tr><th>{t('When', 'কখন')}</th><th>{t('What', 'কী')}</th><th>{t('Input', 'ইনপুট')}</th><th /></tr></thead>
      <tbody>{(data ?? []).map((r) => <tr key={r.id}><td>{when(r.at)}</td><td>{r.kind}<div className="muted">{(r.reqIds ?? []).join(', ')}</div></td><td className="muted" style={{ fontSize: 12 }}>{JSON.stringify(r.input).slice(0, 120)}</td><td>{r.ok ? <span className="pill ok">OK</span> : <span className="pill bad">{t('Failed', 'ব্যর্থ')}</span>}</td></tr>)}</tbody>
    </table></div>
  );
}

/** How-to media coverage (P0 4.1): every guided step needs an animation, a video or a checked link. Links carry start/end, source and licence. */
export function CoveragePage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/activities/coverage');
  const anims = useLoad<any>('/admin/animations');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<any>(null);
  const save = async () => {
    try {
      await api(`/admin/activities/${encodeURIComponent(edit.itemSlug)}/link`, 'PATCH', { linkUrl: edit.linkUrl || null, linkStart: edit.linkStart === '' ? null : edit.linkStart, linkEnd: edit.linkEnd === '' ? null : edit.linkEnd, linkSource: edit.linkSource || null, linkLicense: edit.linkLicense || null, preferred: edit.preferred || null });
      toast(t('Saved', 'সেভ হয়েছে')); setEdit(null); reload(); anims.reload();
    } catch (e: any) { toast(e.message); }
  };
  if (error) return <div className="err">{error}</div>;
  const rows = (anims.data?.rows ?? []).filter((a: any) => !q || a.itemSlug.includes(q.toLowerCase()));
  return (
    <>
      <Header title={t('How-to media coverage', 'কীভাবে-করবেন মিডিয়া')} sub={t('Every step in a guided routine must show how to do it. Routines with a bare step cannot be published.', 'গাইডেড রুটিনের প্রতিটি ধাপে কীভাবে করতে হয় দেখাতে হবে। খালি ধাপসহ রুটিন প্রকাশ করা যায় না।')}>
        <input className="input" style={{ width: 220 }} placeholder={t('Search slug', 'স্লাগ খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
      </Header>
      {data && <>
        <div className={`note ${data.bareSteps.length ? 'bad' : 'ok'}`}><b>{data.bareSteps.length ? t(`${data.bareSteps.length} routine steps have no media`, `${data.bareSteps.length}টি ধাপে মিডিয়া নেই`) : t(`All ${data.steps} routine steps have how-to media`, `${data.steps}টি ধাপের সবগুলোতে মিডিয়া আছে`)}</b>
          {data.bareSteps.length > 0 && <span className="sub">{data.bareSteps.slice(0, 30).join(', ')}</span>}</div>
        <div className="tablewrap" style={{ marginTop: 12 }}><table>
          <thead><tr><th>{t('Kind', 'ধরন')}</th><th>{t('Items', 'আইটেম')}</th><th>{t('Animation', 'অ্যানিমেশন')}</th><th>{t('Video', 'ভিডিও')}</th><th>{t('Link', 'লিংক')}</th><th>{t('Reviewed', 'যাচাইকৃত')}</th><th>{t('None', 'কিছুই নেই')}</th></tr></thead>
          <tbody>{data.kinds.map((k: any) => <tr key={k.kind}><td><b>{k.kind}</b></td><td>{k.items}</td><td>{k.animation}</td><td>{k.video}</td><td>{k.link}</td><td>{k.reviewed}</td><td>{k.none ? <span className="pill bad">{k.none}</span> : 0}</td></tr>)}</tbody>
        </table></div>
      </>}
      <h2 style={{ marginTop: 20 }}>{t('Video links', 'ভিডিও লিংক')}</h2>
      <div className="tablewrap"><table>
        <thead><tr><th>{t('Activity', 'অ্যাক্টিভিটি')}</th><th>{t('Link', 'লিংক')}</th><th>{t('Shows first', 'আগে দেখায়')}</th><th /></tr></thead>
        <tbody>{rows.slice(0, 200).map((a: any) => (
          <tr key={a.itemSlug}><td><b>{a.itemSlug}</b></td>
            <td>{a.linkUrl ? <a href={a.linkUrl} target="_blank" rel="noreferrer">{a.linkUrl.slice(0, 40)}</a> : <span className="muted">—</span>}{a.linkUrl && <div className="muted">{a.linkStart ?? 0}–{a.linkEnd ?? '…'} s · {a.linkSource ?? ''} · {a.linkLicense ?? ''} {a.linkOk === false ? '· ⚠ broken' : a.linkOk ? '· ok' : ''}</div>}</td>
            <td>{a.preferred ?? 'ANIMATION'}</td>
            <td><button className="btn soft sm" onClick={() => setEdit({ ...a, linkStart: a.linkStart ?? '', linkEnd: a.linkEnd ?? '' })}><Link2 size={14} /></button></td></tr>
        ))}</tbody>
      </table></div>
      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}><div className="drawer" onClick={(e) => e.stopPropagation()}>
          <h1 style={{ fontSize: 20 }}>{edit.itemSlug}</h1>
          <label className="f"><span>{t('Video link (https, YouTube or a file)', 'ভিডিও লিংক (https)')}</span><input className="input" value={edit.linkUrl ?? ''} onChange={(e) => setEdit({ ...edit, linkUrl: e.target.value })} /></label>
          <div className="row"><label className="f" style={{ width: 120 }}><span>{t('Start (s)', 'শুরু (সে.)')}</span><input className="input" type="number" value={edit.linkStart} onChange={(e) => setEdit({ ...edit, linkStart: e.target.value })} /></label>
            <label className="f" style={{ width: 120 }}><span>{t('End (s)', 'শেষ (সে.)')}</span><input className="input" type="number" value={edit.linkEnd} onChange={(e) => setEdit({ ...edit, linkEnd: e.target.value })} /></label></div>
          <label className="f"><span>{t('Source (channel or site)', 'উৎস')}</span><input className="input" value={edit.linkSource ?? ''} onChange={(e) => setEdit({ ...edit, linkSource: e.target.value })} /></label>
          <label className="f"><span>{t('Licence', 'লাইসেন্স')}</span><input className="input" value={edit.linkLicense ?? ''} onChange={(e) => setEdit({ ...edit, linkLicense: e.target.value })} /></label>
          <label className="f"><span>{t('Show first', 'আগে দেখান')}</span><select className="input" value={edit.preferred ?? 'ANIMATION'} onChange={(e) => setEdit({ ...edit, preferred: e.target.value })}>{['ANIMATION', 'VIDEO', 'LINK'].map((x) => <option key={x}>{x}</option>)}</select></label>
          <div className="row"><button className="btn" onClick={save}>{t('Save', 'সেভ')}</button><button className="btn soft" onClick={() => setEdit(null)}>{t('Cancel', 'বাতিল')}</button></div>
        </div></div>
      )}
    </>
  );
}

/** Share funnel by card type and headline (21.23): created → shared → opened → installed → joined. */
export function ShareFunnelPage() {
  const { data, error } = useLoad<any>('/admin/share/funnel');
  if (error) return <div className="err">{error}</div>;
  const rate = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  return (
    <>
      <Header title={t('Share funnel', 'শেয়ার ফানেল')} sub={t('Which card and headline brings people in. The three headlines per card are an A/B test.', 'কোন কার্ড ও শিরোনাম মানুষ আনে। প্রতি কার্ডের তিনটি শিরোনাম একটি A/B টেস্ট।')} />
      {data && <>
        <p className="sub">{t('Since', 'থেকে')} {when(data.since)} · {t('invite links', 'আমন্ত্রণ লিংক')}: {data.invites.opened} {t('opened', 'খোলা')}, {data.invites.installed} {t('installed', 'ইনস্টল')}</p>
        <div className="tablewrap"><table>
          <thead><tr><th>{t('Card', 'কার্ড')}</th><th>{t('Headline', 'শিরোনাম')}</th><th>{t('Made', 'তৈরি')}</th><th>{t('Shared', 'শেয়ার')}</th><th>{t('Opened', 'খোলা')}</th><th>{t('Installed', 'ইনস্টল')}</th><th>{t('Joined', 'যোগদান')}</th><th>{t('Open → join', 'খোলা → যোগ')}</th></tr></thead>
          <tbody>{data.rows.map((r: any) => <tr key={`${r.type}:${r.variant}`}><td><b>{r.type}</b></td><td>{['A', 'B', 'C'][r.variant] ?? r.variant}</td><td>{r.created}</td><td>{r.shared}</td><td>{r.opened}</td><td>{r.installed}</td><td>{r.joined}</td><td>{rate(r.joined, r.opened)}</td></tr>)}</tbody>
        </table></div>
        {!data.rows.length && <p className="sub">{t('No cards shared yet.', 'এখনো কোনো কার্ড শেয়ার হয়নি।')}</p>}
      </>}
      <p className="sub" style={{ marginTop: 12 }}>{t('Preview a card:', 'কার্ডের প্রিভিউ:')} <code>{API_BASE}/c/&lt;id&gt;/og.png</code></p>
    </>
  );
}
