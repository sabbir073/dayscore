'use client';

import { Bug, CheckCircle2, EyeOff, RotateCcw, Search } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, t, useLoad, when } from '@/lib/ui';

const STATUS: [string, [string, string]][] = [['OPEN', ['Open', 'খোলা']], ['FIXED', ['Fixed', 'ঠিক হয়েছে']], ['IGNORED', ['Ignored', 'উপেক্ষিত']], ['ALL', ['All', 'সব']]];
const KIND: Record<string, [string, string]> = {
  FLUTTER: ['Screen error', 'স্ক্রিনের ভুল'], PLATFORM: ['Phone error', 'ফোনের ভুল'], ZONE: ['Background error', 'ব্যাকগ্রাউন্ডের ভুল'], ISOLATE: ['Worker error', 'ওয়ার্কারের ভুল'], NATIVE: ['Native crash', 'নেটিভ ক্র্যাশ'],
};
const pill = (s: string) => (s === 'OPEN' ? 'bad' : s === 'FIXED' ? 'ok' : '');

/** Admin → Crash reports: errors from phones, grouped by bug, with every detail needed to fix them. */
export function CrashesPage({ toast }: { toast: (s: string) => void }) {
  const [status, setStatus] = useState('OPEN');
  const [q, setQ] = useState('');
  const [version, setVersion] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const qs = new URLSearchParams({ status, ...(q ? { q } : {}), ...(version ? { version } : {}) }).toString();
  const { data, error, reload } = useLoad<any>(`/admin/crashes?${qs}`);
  const total = (s: string) => data?.totals?.find((x: any) => x.status === s);
  return (
    <>
      <Header title={t('Crash reports', 'ক্র্যাশ রিপোর্ট')} sub={t('Errors that happened on people’s phones, grouped by bug. Each report has the stack, app version, phone, screen and the last steps before it. Mark a bug Fixed once a new version ships; it opens again by itself if it happens in a newer version.', 'মানুষের ফোনে ঘটা ভুলগুলো, বাগ অনুযায়ী সাজানো। প্রতিটি রিপোর্টে স্ট্যাক, অ্যাপ ভার্সন, ফোন, স্ক্রিন ও তার আগের শেষ ধাপগুলো থাকে। নতুন ভার্সন বের হলে "ঠিক হয়েছে" চিহ্ন দিন; নতুন ভার্সনে আবার ঘটলে নিজে থেকেই খুলে যাবে।')} />
      {error && <div className="err">{error}</div>}
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card"><div className="sub">{t('Open bugs', 'খোলা বাগ')}</div><b style={{ fontSize: 26 }}>{total('OPEN')?._count ?? 0}</b><div className="sub">{(total('OPEN')?._sum?.count ?? 0).toLocaleString()} {t('reports', 'রিপোর্ট')}</div></div>
        <div className="card"><div className="sub">{t('Reports in the last 24 hours', 'গত ২৪ ঘণ্টার রিপোর্ট')}</div><b style={{ fontSize: 26 }}>{data?.last24 ?? 0}</b></div>
        <div className="card"><div className="sub">{t('Fixed', 'ঠিক হয়েছে')}</div><b style={{ fontSize: 26 }}>{total('FIXED')?._count ?? 0}</b></div>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <div className="chips" style={{ marginBottom: 0 }}>{STATUS.map(([k, l]) => <button key={k} className={`chip ${status === k ? 'on' : ''}`} onClick={() => setStatus(k)}>{t(l[0], l[1])}</button>)}</div>
        <select className="input" style={{ width: 160 }} value={version} onChange={(e) => setVersion(e.target.value)}>
          <option value="">{t('All versions', 'সব ভার্সন')}</option>
          {data?.versions?.map((v: any) => <option key={v.version} value={v.version}>{v.version} ({v.count})</option>)}
        </select>
        <label className="row" style={{ gap: 6 }}><Search size={16} /><input className="input" placeholder={t('Search message or code place', 'বার্তা বা কোডের জায়গা খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="card">
        {data && !data.groups.length && <div className="sub">{t('No crash reports here. Good news.', 'এখানে কোনো ক্র্যাশ রিপোর্ট নেই। ভালো খবর।')}</div>}
        {!!data?.groups?.length && <div className="tablewrap"><table><thead><tr>
          <th>{t('Error', 'ভুল')}</th><th>{t('Kind', 'ধরন')}</th><th>{t('Reports', 'রিপোর্ট')}</th><th>{t('People', 'মানুষ')}</th><th>{t('Versions', 'ভার্সন')}</th><th>{t('Last seen', 'শেষ দেখা')}</th><th>{t('Status', 'অবস্থা')}</th>
        </tr></thead><tbody>
          {data.groups.map((g: any) => (
            <tr key={g.id} className="click" onClick={() => setOpen(g.id)}>
              <td style={{ maxWidth: 460 }}><b style={{ wordBreak: 'break-word' }}>{g.message}</b>{g.fatal && <span className="pill bad" style={{ marginLeft: 6 }}>{t('closed the app', 'অ্যাপ বন্ধ হয়েছে')}</span>}<div className="sub" style={{ fontFamily: 'monospace', fontSize: 12 }}>{g.topFrame}</div></td>
              <td>{t(...(KIND[g.kind] ?? [g.kind, g.kind]))}</td><td>{g.count}</td><td>{g.users}</td>
              <td className="sub">{g.firstVersion === g.lastVersion ? g.lastVersion : `${g.firstVersion} → ${g.lastVersion}`}</td>
              <td className="sub">{when(g.lastSeen)}</td><td><span className={`pill ${pill(g.status)}`}>{t(...(STATUS.find((s) => s[0] === g.status)?.[1] ?? [g.status, g.status]))}</span></td>
            </tr>
          ))}
        </tbody></table></div>}
      </div>
      {open && <CrashDrawer id={open} onClose={() => setOpen(null)} onChanged={() => reload()} toast={toast} />}
    </>
  );
}

function CrashDrawer({ id, onClose, onChanged, toast }: { id: string; onClose: () => void; onChanged: () => void; toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>(`/admin/crashes/${id}`);
  const [pick, setPick] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const g = data?.group;
  const e = data?.events?.[pick];
  const who = (uid?: string | null) => (uid ? data?.users?.find((u: any) => u.id === uid) : null);
  const set = async (body: Record<string, unknown>, done: string) => {
    try { await api(`/admin/crashes/${id}`, 'PATCH', body); toast(done); reload(); onChanged(); } catch (err: any) { toast(err.message); }
  };
  const copy = () => {
    if (!e) return;
    const text = [`${g.message}`, `App ${e.appVersion} (${e.build}) · ${e.platform} ${e.osVersion} · ${e.device} · screen ${e.route}`, '', e.stack, '', 'Steps before:', ...(e.breadcrumbs ?? [])].join('\n');
    navigator.clipboard?.writeText(text).then(() => toast(t('Copied', 'কপি হয়েছে')));
  };
  return (
    <Drawer title={t('Crash details', 'ক্র্যাশের বিস্তারিত')} onClose={onClose}>
      {error && <div className="err">{error}</div>}
      {!g ? <div className="sub">{t('Loading...', 'লোড হচ্ছে...')}</div> : <>
        <div className="card" style={{ marginBottom: 12 }}>
          <b style={{ wordBreak: 'break-word' }}><Bug size={16} /> {g.message}</b>
          <div className="sub" style={{ marginTop: 6 }}>{g.count} {t('reports', 'রিপোর্ট')} · {g.users} {t('people', 'জন')} · {t('first', 'প্রথম')} {when(g.firstSeen)} ({g.firstVersion}) · {t('last', 'শেষ')} {when(g.lastSeen)} ({g.lastVersion})</div>
          <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {g.status !== 'FIXED' && <button className="btn sm" onClick={() => set({ status: 'FIXED' }, t('Marked fixed', 'ঠিক হয়েছে চিহ্নিত'))}><CheckCircle2 size={15} /> {t('Mark fixed', 'ঠিক হয়েছে')}</button>}
            {g.status !== 'IGNORED' && <button className="btn ghost sm" onClick={() => set({ status: 'IGNORED' }, t('Ignored', 'উপেক্ষা করা হয়েছে'))}><EyeOff size={15} /> {t('Ignore', 'উপেক্ষা')}</button>}
            {g.status !== 'OPEN' && <button className="btn ghost sm" onClick={() => set({ status: 'OPEN' }, t('Opened again', 'আবার খোলা হয়েছে'))}><RotateCcw size={15} /> {t('Open again', 'আবার খুলুন')}</button>}
          </div>
          <label className="f" style={{ marginTop: 10 }}><span>{t('Note for the team', 'টিমের জন্য নোট')}</span>
            <textarea className="input" rows={2} value={note ?? g.note ?? ''} onChange={(ev) => setNote(ev.target.value)} onBlur={() => note !== null && note !== (g.note ?? '') && set({ note }, t('Note saved', 'নোট সেভ হয়েছে'))} /></label>
        </div>
        <div className="grid g4" style={{ marginBottom: 12 }}>
          {([['versions', ['App versions', 'অ্যাপ ভার্সন']], ['platforms', ['Platforms', 'প্ল্যাটফর্ম']], ['devices', ['Phones', 'ফোন']], ['os', ['System versions', 'সিস্টেম ভার্সন']]] as const).map(([k, l]) => (
            <div className="card" key={k}><b style={{ fontSize: 13 }}>{t(l[0], l[1])}</b>{(data.spread[k] as [string, number][]).slice(0, 5).map(([n, c]) => <div className="row spread sub" key={n} style={{ fontSize: 13 }}><span>{n}</span><span>{c}</span></div>)}</div>
          ))}
        </div>
        <div className="row spread" style={{ marginBottom: 6 }}>
          <b>{t('Report', 'রিপোর্ট')} {pick + 1} / {data.events.length}</b>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn ghost sm" disabled={pick === 0} onClick={() => setPick(pick - 1)}>{t('Newer', 'নতুন')}</button>
            <button className="btn ghost sm" disabled={pick >= data.events.length - 1} onClick={() => setPick(pick + 1)}>{t('Older', 'পুরোনো')}</button>
            <button className="btn ghost sm" onClick={copy}>{t('Copy all', 'সব কপি')}</button>
          </div>
        </div>
        {e && <div className="card">
          <div className="tablewrap"><table><tbody>
            <tr><td>{t('When', 'কখন')}</td><td>{when(e.createdAt)}</td></tr>
            <tr><td>{t('App', 'অ্যাপ')}</td><td>{e.appVersion}{e.build ? ` (${e.build})` : ''}</td></tr>
            <tr><td>{t('Phone', 'ফোন')}</td><td>{e.device || '—'} · {e.platform} {e.osVersion}</td></tr>
            <tr><td>{t('Screen', 'স্ক্রিন')}</td><td style={{ fontFamily: 'monospace' }}>{e.route || '—'}</td></tr>
            <tr><td>{t('Language', 'ভাষা')}</td><td>{e.locale || '—'}</td></tr>
            <tr><td>{t('Person', 'ব্যক্তি')}</td><td>{who(e.userId) ? `${who(e.userId).name} · ${who(e.userId).email}` : t('Not signed in', 'সাইন ইন ছিল না')}</td></tr>
            {Object.entries(e.extra ?? {}).map(([k, v]) => <tr key={k}><td>{k}</td><td className="sub">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</td></tr>)}
          </tbody></table></div>
          <div className="sub" style={{ fontWeight: 700, margin: '12px 0 4px' }}>{t('Message', 'বার্তা')}</div>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, background: 'var(--muted, #f4f2f8)', padding: 10, borderRadius: 8 }}>{e.message}</pre>
          <div className="sub" style={{ fontWeight: 700, margin: '12px 0 4px' }}>{t('Stack', 'স্ট্যাক')}</div>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, maxHeight: 360, overflow: 'auto', background: 'var(--muted, #f4f2f8)', padding: 10, borderRadius: 8 }}>{e.stack || '—'}</pre>
          <div className="sub" style={{ fontWeight: 700, margin: '12px 0 4px' }}>{t('Steps before the error (newest last)', 'ভুলের আগের ধাপ (সবশেষেরটি নিচে)')}</div>
          {(e.breadcrumbs ?? []).length ? <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>{e.breadcrumbs.map((c: string, i: number) => <li key={i}>{c}</li>)}</ol> : <div className="sub">—</div>}
        </div>}
      </>}
    </Drawer>
  );
}
