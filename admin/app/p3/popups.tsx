'use client';

import { Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Header, LANG, StatusPill, lx, t, useLoad, when } from '@/lib/ui';

/**
 * Master Prompt L.1 (M54): the popup builder. Single popups, step tours and pointer tips for any page, with audience,
 * trigger, frequency, schedule, A/B versions, a phone preview, test users, versions with roll-back and the results funnel.
 */
const TYPES: [string, string, string][] = [['SINGLE', 'Single popup', 'একক পপআপ'], ['TOUR', 'Step popup (tour)', 'ধাপে ধাপে পপআপ'], ['TIP', 'Pointer tip', 'পয়েন্টার টিপ']];
const KINDS: [string, string, string][] = [['MODAL', 'Centre', 'মাঝখানে'], ['SHEET', 'Bottom sheet', 'নিচের শিট'], ['BANNER', 'Top banner', 'ওপরের ব্যানার'], ['FULL', 'Full screen', 'পুরো স্ক্রিন'], ['TIP', 'Pointer tip', 'পয়েন্টার টিপ']];
const ACTIONS: [string, string, string][] = [['CLOSE', 'Close', 'বন্ধ'], ['NEXT', 'Next step', 'পরের ধাপ'], ['PAGE', 'Open a page', 'পেজ খোলা'], ['FEATURE', 'Open a feature', 'ফিচার খোলা'], ['LINK', 'Open a web link (https)', 'ওয়েব লিংক (https)'], ['DONE_ITEM', 'Mark a plan item done', 'প্ল্যানের কাজ শেষ করা'], ['POPUP', 'Start another popup', 'অন্য পপআপ শুরু']];
const TRIGGERS: [string, string, string][] = [['OPEN', 'When the page opens', 'পেজ খুললে'], ['DELAY', 'After a delay', 'কিছুক্ষণ পর'], ['NTH_VISIT', 'After the Nth visit', 'N-তম বার এলে'], ['EVENT', 'After an event', 'কোনো ঘটনার পর'], ['TIME', 'At a time of day', 'দিনের নির্দিষ্ট সময়ে']];
const FREQ: [string, string, string][] = [['ONCE', 'Once ever', 'একবারই'], ['DAILY', 'Once a day', 'দিনে একবার'], ['EVERY_N_DAYS', 'Every N days', 'প্রতি N দিনে'], ['MAX_TOTAL', 'At most N times', 'সর্বোচ্চ N বার']];
const NEXT: Record<string, string[]> = { DRAFT: ['SCHEDULED', 'LIVE'], SCHEDULED: ['LIVE', 'PAUSED', 'DRAFT'], LIVE: ['PAUSED', 'ENDED'], PAUSED: ['LIVE', 'ENDED'], ENDED: ['DRAFT'] };
const tl = (list: [string, string, string][], k: string) => { const r = list.find((x) => x[0] === k); return r ? t(r[1], r[2]) : k; };
const blankStep = (variant = 'A', kind = 'MODAL') => ({ variant, kind, uiKey: '', content: { title: { bn: '', en: '' }, body: { bn: '', en: '' } }, mediaAssetId: '', buttons: [] as any[], style: { size: 'M', theme: 'APP' } });
const blank = () => ({ name: '', type: 'SINGLE', pages: ['/home'], priority: 10, startAt: null, endAt: null, frequency: { kind: 'ONCE', n: 1 }, abTest: null as any, look: { outsideCloses: true }, steps: [blankStep()], audience: {} as any, triggers: [{ kind: 'OPEN', params: {} }] as any[], status: 'DRAFT' });
const local = (v?: string | null) => (v ? new Date(new Date(v).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export function PopupsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/popups');
  const meta = useLoad<any>('/admin/popups/meta');
  const [open, setOpen] = useState<string | null>(null);
  if (open && meta.data) return <Builder id={open === 'new' ? null : open} meta={meta.data} toast={toast} onBack={() => { setOpen(null); reload(); }} />;
  return (
    <>
      <Header title={t('Popups', 'পপআপ')} sub={t('Announcements, step-by-step tours and pointer tips for any page of the app. A person sees one popup at a time, the higher priority first, and at most the daily limit set in App controls.', 'অ্যাপের যেকোনো পেজের জন্য ঘোষণা, ধাপে ধাপে ট্যুর ও পয়েন্টার টিপ। একজন একবারে একটি পপআপ দেখেন, বেশি অগ্রাধিকারেরটি আগে, আর দিনে সর্বোচ্চ সীমা অ্যাপ কন্ট্রোলে ঠিক করা।')}>
        <button className="btn" onClick={() => setOpen('new')}><Plus size={16} /> {t('New popup', 'নতুন পপআপ')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      <div className="card">
        {data?.length === 0 && <div className="sub">{t('No popups yet. Make the first one.', 'এখনো কোনো পপআপ নেই। প্রথমটি বানান।')}</div>}
        {!!data?.length && <div className="tablewrap"><table><thead><tr><th>{t('Name', 'নাম')}</th><th>{t('Type', 'ধরন')}</th><th>{t('Pages', 'পেজ')}</th><th>{t('Status', 'অবস্থা')}</th><th>{t('Priority', 'অগ্রাধিকার')}</th><th>{t('Seen by', 'দেখেছেন')}</th><th>{t('Changed', 'পরিবর্তন')}</th></tr></thead>
          <tbody>{data.map((p) => (
            <tr key={p.id} className="click" onClick={() => setOpen(p.id)}>
              <td><b>{p.name}</b>{p.testers > 0 && <span className="pill info" style={{ marginLeft: 6 }}>{t('test users', 'টেস্ট ইউজার')} {p.testers}</span>}</td>
              <td>{tl(TYPES, p.type)} · {p.steps}</td><td className="sub">{p.pages.join(', ')}</td>
              <td><StatusPill v={p.status} />{p.liveNow && <span className="pill ok" style={{ marginLeft: 4 }}>{t('showing now', 'এখন দেখাচ্ছে')}</span>}</td>
              <td>{p.priority}</td><td>{p.shown}</td><td className="sub">{when(p.updatedAt)}</td>
            </tr>))}</tbody></table></div>}
      </div>
    </>
  );
}

function Builder({ id, meta, toast, onBack }: { id: string | null; meta: any; toast: (s: string) => void; onBack: () => void }) {
  const [pid, setPid] = useState(id);
  const [p, setP] = useState<any>(id ? null : blank());
  const [variant, setVariant] = useState('A');
  const [at, setAt] = useState(0);
  const [lang, setLang] = useState<'bn' | 'en'>(LANG);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'build' | 'results' | 'versions'>('build');
  const loaded = useLoad<any>(pid ? `/admin/popups/${pid}` : null, [pid]);
  if (pid && loaded.data && !p) setP({ ...loaded.data, abTest: loaded.data.abTest ?? null });
  if (!p) return <div className="sub">{loaded.error ?? t('Loading...', 'লোড হচ্ছে...')}</div>;

  const set = (k: string, v: any) => setP((x: any) => ({ ...x, [k]: v }));
  const aud = (k: string, v: any) => set('audience', { ...p.audience, [k]: v });
  const variants: string[] = p.abTest?.variants?.length >= 2 ? p.abTest.variants.map((v: any) => v.key) : ['A'];
  const mine = p.steps.map((s: any, i: number) => ({ s, i })).filter((x: any) => (x.s.variant ?? 'A') === variant);
  const cur = mine[Math.min(at, mine.length - 1)];
  const setStep = (patch: any) => set('steps', p.steps.map((s: any, i: number) => (i === cur.i ? { ...s, ...patch } : s)));
  const setTxt = (f: 'title' | 'body', l: 'bn' | 'en', v: string) => setStep({ content: { ...cur.s.content, [f]: { ...cur.s.content[f], [l]: v } } });
  const keys = meta.pages.filter((x: any) => p.pages.includes(x.route)).flatMap((x: any) => x.keys.map((k: any) => ({ ...k, route: x.route })));
  const toggle = (list: string[] | undefined, v: string) => ((list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v]);
  const setType = (type: string) => setP((x: any) => ({ ...x, type, steps: type === 'TOUR' ? (x.steps.length >= 2 ? x.steps : [...x.steps, ...variants.map((v) => blankStep(v))]) : variants.map((v) => ({ ...(x.steps.find((s: any) => (s.variant ?? 'A') === v) ?? blankStep(v)), kind: type === 'TIP' ? 'TIP' : (x.steps[0]?.kind === 'TIP' ? 'MODAL' : x.steps[0]?.kind ?? 'MODAL') })) }));
  const setAb = (n: number) => {
    if (n < 2) return setP((x: any) => ({ ...x, abTest: null, steps: x.steps.filter((s: any) => (s.variant ?? 'A') === 'A') }));
    const ks = 'ABC'.slice(0, n).split('');
    setP((x: any) => ({ ...x, abTest: { variants: ks.map((k) => ({ key: k, percent: Math.round(100 / n) })), winner: null }, steps: [...x.steps.filter((s: any) => ks.includes(s.variant ?? 'A')), ...ks.filter((k) => !x.steps.some((s: any) => (s.variant ?? 'A') === k)).flatMap((k) => x.steps.filter((s: any) => (s.variant ?? 'A') === 'A').map((s: any) => ({ ...s, id: undefined, variant: k })))] }));
  };
  const run = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { const r = await fn(); if (r?.id) { setPid(r.id); setP({ ...r, abTest: r.abTest ?? null }); } toast(ok); } catch (e: any) { toast(e.message); } setBusy(false); };
  const save = (status?: string) => run(() => api(pid ? `/admin/popups/${pid}` : '/admin/popups', pid ? 'PUT' : 'POST', { ...p, status }), t('Saved. Phones pick it up within a minute.', 'সেভ হয়েছে। এক মিনিটের মধ্যে ফোনে পৌঁছাবে।'));
  const Sel = ({ label, value, opts, onChange }: { label: string; value: string; opts: [string, string][]; onChange: (v: string) => void }) => (
    <label className="f"><span>{label}</span><select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>);
  const Chips = ({ label, all, value, onChange }: { label: string; all: [string, string][]; value?: string[]; onChange: (v: string[]) => void }) => (
    <div style={{ marginBottom: 14 }}><div className="sub" style={{ fontWeight: 700, marginBottom: 4 }}>{label}</div><div className="chips" style={{ marginBottom: 0 }}>{all.map(([k, n]) => <button key={k} className={`chip ${(value ?? []).includes(k) ? 'on' : ''}`} onClick={() => onChange(toggle(value, k))}>{n}</button>)}</div></div>);

  return (
    <>
      <Header title={p.name || t('New popup', 'নতুন পপআপ')} sub={pid ? `${tl(TYPES, p.type)} · ${t('version', 'সংস্করণ')} ${p.version}` : t('Not saved yet', 'এখনো সেভ হয়নি')}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn ghost" onClick={onBack}>{t('Back to list', 'তালিকায় ফিরুন')}</button>
          {pid && <button className="btn ghost" disabled={busy} onClick={() => run(() => api(`/admin/popups/${pid}/copy`, 'POST'), t('Copied as a new draft', 'নতুন খসড়া হিসেবে কপি হয়েছে'))}><Copy size={15} /> {t('Copy', 'কপি')}</button>}
          <button className="btn" disabled={busy} onClick={() => save()}>{t('Save', 'সেভ')}</button>
        </div>
      </Header>
      {pid && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusPill v={p.status} />{p.liveNow && <span className="pill ok">{t('showing now', 'এখন দেখাচ্ছে')}</span>}
            <span className="sub">{t('Change to', 'বদলান')}:</span>
            {(NEXT[p.status] ?? []).map((s) => <button key={s} className={`btn sm ${s === 'LIVE' ? '' : 'ghost'}`} disabled={busy} onClick={() => run(() => api(`/admin/popups/${pid}/status`, 'POST', { status: s }), t('Status changed', 'অবস্থা বদলেছে'))}>{s === 'LIVE' ? t('Go live', 'লাইভ করুন') : s === 'SCHEDULED' ? t('Schedule', 'সময় ঠিক করুন') : s === 'PAUSED' ? t('Pause', 'থামান') : s === 'ENDED' ? t('End', 'শেষ করুন') : t('Back to draft', 'খসড়ায় ফেরান')}</button>)}
            <span style={{ flex: 1 }} />
            {(['build', 'results', 'versions'] as const).map((k) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{k === 'build' ? t('Builder', 'বিল্ডার') : k === 'results' ? t('Results', 'ফলাফল') : t('Versions', 'সংস্করণ')}</button>)}
          </div>
          <div className="sub" style={{ marginTop: 8 }}>{t('Save your edits first; the status buttons use the saved version. Test users see a draft or paused popup on their own phone.', 'আগে সেভ করুন; অবস্থার বোতাম সেভ করা সংস্করণে কাজ করে। টেস্ট ইউজাররা খসড়া বা থামানো পপআপ নিজের ফোনে দেখেন।')}</div>
        </div>)}
      {tab === 'results' && pid && <Results id={pid} p={p} busy={busy} onWinner={(v) => run(() => api(`/admin/popups/${pid}/winner`, 'POST', { variant: v }), t('Done', 'হয়েছে'))} />}
      {tab === 'versions' && pid && (
        <div className="card">
          {!p.versions?.length && <div className="sub">{t('No earlier versions yet. Each save keeps the one before it.', 'এখনো আগের সংস্করণ নেই। প্রতিটি সেভে আগেরটি রাখা হয়।')}</div>}
          {p.versions?.map((v: any) => (<div className="row spread" key={v.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}><span><b>{t('Version', 'সংস্করণ')} {v.version}</b> <span className="sub">· {when(v.at)}{v.by ? ` · ${v.by}` : ''}</span></span><button className="btn ghost sm" disabled={busy} onClick={() => confirm(t(`Go back to version ${v.version}? The status stays as it is.`, `সংস্করণ ${v.version}-এ ফিরবেন? অবস্থা যেমন আছে তেমনই থাকবে।`)) && run(() => api(`/admin/popups/${pid}/rollback/${v.version}`, 'POST'), t('Rolled back', 'ফেরানো হয়েছে'))}>{t('Roll back to this', 'এটিতে ফিরুন')}</button></div>))}
        </div>)}
      {tab === 'build' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 16, alignItems: 'start' }}>
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <b>1. {t('What and where', 'কী এবং কোথায়')}</b>
              <div className="grid" style={{ gridTemplateColumns: '2fr 1fr 110px', marginTop: 10 }}>
                <label className="f"><span>{t('Name (only admins see it)', 'নাম (শুধু অ্যাডমিন দেখেন)')}</span><input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} /></label>
                <Sel label={t('Type', 'ধরন')} value={p.type} opts={TYPES.map((x) => [x[0], t(x[1], x[2])])} onChange={setType} />
                <label className="f"><span>{t('Priority 0-100', 'অগ্রাধিকার ০-১০০')}</span><input className="input" type="number" value={p.priority} onChange={(e) => set('priority', Number(e.target.value))} /></label>
              </div>
              <Chips label={t('Pages', 'পেজ')} all={meta.pages.map((x: any) => [x.route, `${lx(x.name)}`])} value={p.pages} onChange={(v) => set('pages', v)} />
              <div className="sub">{t('Never shown over the safety sheet, sick-day care, payment, a running gym session or the guided player.', 'সেফটি শিট, অসুস্থ দিনের যত্ন, পেমেন্ট, চলমান জিম সেশন বা গাইডেড প্লেয়ারের ওপর কখনো দেখায় না।')}</div>
            </div>

            <div className="card" style={{ marginBottom: 16 }}>
              <div className="row spread" style={{ flexWrap: 'wrap', gap: 8 }}>
                <b>2. {t('Content', 'কনটেন্ট')}</b>
                <div className="row" style={{ gap: 6 }}>
                  <span className="sub">A/B:</span>{[1, 2, 3].map((n) => <button key={n} className={`chip ${variants.length === n ? 'on' : ''}`} onClick={() => { setAb(n); setVariant('A'); setAt(0); }}>{n === 1 ? t('off', 'বন্ধ') : `${n} ${t('versions', 'সংস্করণ')}`}</button>)}
                </div>
              </div>
              {variants.length > 1 && (<div className="row" style={{ gap: 8, margin: '10px 0', flexWrap: 'wrap', alignItems: 'center' }}>
                {variants.map((k, i) => (<span key={k} className="row" style={{ gap: 4, alignItems: 'center' }}><button className={`chip ${variant === k ? 'on' : ''}`} onClick={() => { setVariant(k); setAt(0); }}>{t('Version', 'সংস্করণ')} {k}</button>
                  <input className="input" style={{ width: 70 }} type="number" value={p.abTest.variants[i].percent} onChange={(e) => set('abTest', { ...p.abTest, variants: p.abTest.variants.map((v: any, j: number) => (j === i ? { ...v, percent: Number(e.target.value) } : v)) })} />%</span>))}
              </div>)}
              <div className="chips" style={{ marginTop: 10 }}>
                {mine.map((x: any, n: number) => <button key={n} className={`chip ${n === at ? 'on' : ''}`} onClick={() => setAt(n)}>{p.type === 'TOUR' ? `${t('Step', 'ধাপ')} ${n + 1}` : t('Content', 'কনটেন্ট')}</button>)}
                {p.type === 'TOUR' && mine.length < 10 && <button className="chip" onClick={() => { set('steps', [...p.steps, blankStep(variant)]); setAt(mine.length); }}><Plus size={13} /> {t('Step', 'ধাপ')}</button>}
                {p.type === 'TOUR' && mine.length > 2 && <button className="chip" onClick={() => { set('steps', p.steps.filter((_: any, i: number) => i !== cur.i)); setAt(Math.max(0, at - 1)); }}><Trash2 size={13} /> {t('Remove this step', 'এই ধাপ মুছুন')}</button>}
              </div>
              {cur && (<>
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  <Sel label={t('Looks like', 'দেখতে')} value={cur.s.kind} opts={(p.type === 'TIP' ? KINDS.filter((k) => k[0] === 'TIP') : KINDS).map((x) => [x[0], t(x[1], x[2])])} onChange={(v) => setStep({ kind: v })} />
                  {cur.s.kind === 'TIP'
                    ? <Sel label={t('Points at', 'যেটি দেখাবে')} value={cur.s.uiKey ?? ''} opts={[['', t('Pick an element', 'একটি অংশ বাছুন')], ...keys.map((k: any) => [k.key, `${lx(k.name)} (${k.route})`] as [string, string])]} onChange={(v) => setStep({ uiKey: v })} />
                    : <Sel label={t('Size', 'আকার')} value={cur.s.style?.size ?? 'M'} opts={[['S', t('Small', 'ছোট')], ['M', t('Medium', 'মাঝারি')], ['L', t('Large', 'বড়')]]} onChange={(v) => setStep({ style: { ...cur.s.style, size: v } })} />}
                  <Sel label={t('Colours', 'রং')} value={cur.s.style?.theme ?? 'APP'} opts={[['APP', t('App theme', 'অ্যাপের থিম')], ['FAITH', t("The person's faith theme", 'ব্যক্তির ধর্মীয় থিম')]]} onChange={(v) => setStep({ style: { ...cur.s.style, theme: v } })} />
                </div>
                {cur.s.kind === 'TIP' && !keys.length && <div className="note warn">{t('The chosen pages have no elements to point at. Pick Home, Plan, Companion, Profile, Diet chart, Medicines or Money.', 'বাছাই করা পেজে দেখানোর মতো অংশ নেই। হোম, পরিকল্পনা, সঙ্গী, প্রোফাইল, ডায়েট চার্ট, ওষুধ বা টাকা বাছুন।')}</div>}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <label className="f"><span>{t('Title (Bangla)', 'শিরোনাম (বাংলা)')}</span><input className="input" value={cur.s.content.title.bn} onChange={(e) => setTxt('title', 'bn', e.target.value)} /></label>
                  <label className="f"><span>{t('Title (English)', 'শিরোনাম (ইংরেজি)')}</span><input className="input" value={cur.s.content.title.en} onChange={(e) => setTxt('title', 'en', e.target.value)} /></label>
                  <label className="f"><span>{t('Text (Bangla)', 'লেখা (বাংলা)')}</span><textarea className="input" value={cur.s.content.body.bn} onChange={(e) => setTxt('body', 'bn', e.target.value)} /></label>
                  <label className="f"><span>{t('Text (English)', 'লেখা (ইংরেজি)')}</span><textarea className="input" value={cur.s.content.body.en} onChange={(e) => setTxt('body', 'en', e.target.value)} /></label>
                </div>
                <div className="sub" style={{ marginTop: -8, marginBottom: 12 }}>{t('**bold**, [link text](https://...), and lines that start with "- " become a list.', '**মোটা**, [লিংকের লেখা](https://...), আর "- " দিয়ে শুরু লাইন তালিকা হয়।')}</div>
                <div className="grid" style={{ gridTemplateColumns: '1fr 2fr' }}>
                  <Sel label={t('Picture', 'ছবি')} value={!cur.s.mediaAssetId ? '' : cur.s.mediaAssetId.startsWith('pose:') ? cur.s.mediaAssetId : 'url'} opts={[['', t('None', 'নেই')], ...meta.poses.map((x: string) => [`pose:${x}`, `${t('Companion', 'সঙ্গী')}: ${x}`] as [string, string]), ['url', t('Image or short video link', 'ছবি বা ছোট ভিডিওর লিংক')]]} onChange={(v) => setStep({ mediaAssetId: v === 'url' ? 'https://' : v })} />
                  {cur.s.mediaAssetId && !cur.s.mediaAssetId.startsWith('pose:') && <label className="f"><span>{t('Link (https). Ends in .mp4: silent video. Ends in .json or .lottie: Lottie animation.', 'লিংক (https)। .mp4 দিয়ে শেষ হলে নীরব ভিডিও। .json বা .lottie দিয়ে শেষ হলে Lottie অ্যানিমেশন।')}</span><input className="input" value={cur.s.mediaAssetId} onChange={(e) => setStep({ mediaAssetId: e.target.value })} /></label>}
                </div>
                <div className="sub" style={{ fontWeight: 700, marginBottom: 6 }}>{t('Buttons (up to two)', 'বোতাম (সর্বোচ্চ দুটি)')}</div>
                {(cur.s.buttons ?? []).map((b: any, bi: number) => {
                  const sb = (patch: any) => setStep({ buttons: cur.s.buttons.map((x: any, j: number) => (j === bi ? { ...x, ...patch } : x)) });
                  return (<div key={bi} className="grid" style={{ gridTemplateColumns: '1fr 1fr 1.2fr 1.2fr auto auto', alignItems: 'end', gap: 8 }}>
                    <label className="f"><span>{t('Label (Bangla)', 'লেখা (বাংলা)')}</span><input className="input" value={b.label?.bn ?? ''} onChange={(e) => sb({ label: { ...b.label, bn: e.target.value } })} /></label>
                    <label className="f"><span>{t('Label (English)', 'লেখা (ইংরেজি)')}</span><input className="input" value={b.label?.en ?? ''} onChange={(e) => sb({ label: { ...b.label, en: e.target.value } })} /></label>
                    <Sel label={t('Does', 'কাজ')} value={b.action} opts={ACTIONS.map((x) => [x[0], t(x[1], x[2])])} onChange={(v) => sb({ action: v })} />
                    {['PAGE', 'FEATURE', 'LINK', 'DONE_ITEM', 'POPUP'].includes(b.action)
                      ? <label className="f"><span>{b.action === 'LINK' ? 'https://...' : b.action === 'POPUP' ? t('Popup id', 'পপআপ আইডি') : b.action === 'DONE_ITEM' ? t('Plan item id (e.g. water-8)', 'প্ল্যান আইটেম আইডি (যেমন water-8)') : t('Page, e.g. /diet/chart', 'পেজ, যেমন /diet/chart')}</span><input className="input" value={b.value ?? ''} onChange={(e) => sb({ value: e.target.value })} /></label> : <span />}
                    <label className="f"><span>{t('Main', 'প্রধান')}</span><input type="checkbox" checked={!!b.primary} onChange={(e) => sb({ primary: e.target.checked })} /></label>
                    <button className="btn ghost sm" style={{ marginBottom: 14 }} onClick={() => setStep({ buttons: cur.s.buttons.filter((_: any, j: number) => j !== bi) })} aria-label="Remove"><Trash2 size={14} /></button>
                  </div>);
                })}
                {(cur.s.buttons ?? []).length < 2 && <button className="btn soft sm" onClick={() => setStep({ buttons: [...(cur.s.buttons ?? []), { label: { bn: '', en: '' }, action: p.type === 'TOUR' ? 'NEXT' : 'CLOSE', value: '', primary: !(cur.s.buttons ?? []).length }] })}><Plus size={14} /> {t('Add a button', 'বোতাম যোগ')}</button>}
                <label className="row" style={{ gap: 8, marginTop: 14 }}><input type="checkbox" checked={p.look?.outsideCloses !== false} onChange={(e) => set('look', { ...p.look, outsideCloses: e.target.checked })} /> {t('Tapping outside closes it (the back button always closes it)', 'বাইরে চাপলে বন্ধ হবে (ব্যাক বোতামে সবসময় বন্ধ হয়)')}</label>
              </>)}
            </div>

            <div className="card" style={{ marginBottom: 16 }}>
              <b>3. {t('Who sees it', 'কারা দেখবেন')}</b>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', marginTop: 10 }}>
                <Sel label={t('Sex', 'লিঙ্গ')} value={p.audience.sex ?? ''} opts={[['', t('Everyone', 'সবাই')], ['FEMALE', t('Women', 'নারী')], ['MALE', t('Men', 'পুরুষ')]]} onChange={(v) => aud('sex', v || undefined)} />
                <Sel label={t('Plan', 'প্ল্যান')} value={p.audience.plan ?? ''} opts={[['', t('Free and premium', 'ফ্রি ও প্রিমিয়াম')], ['FREE', t('Free only', 'শুধু ফ্রি')], ['PREMIUM', t('Premium only', 'শুধু প্রিমিয়াম')]]} onChange={(v) => aud('plan', v || null)} />
                <Sel label={t('Children', 'সন্তান')} value={p.audience.children === true ? 'y' : p.audience.children === false ? 'n' : ''} opts={[['', t('Any', 'যেকোনো')], ['y', t('Has children', 'সন্তান আছে')], ['n', t('No children', 'সন্তান নেই')]]} onChange={(v) => aud('children', v === 'y' ? true : v === 'n' ? false : undefined)} />
                <Sel label={t('Gym or home', 'জিম না বাসা')} value={p.audience.place ?? ''} opts={[['', t('Any', 'যেকোনো')], ['GYM', t('Gym', 'জিম')], ['HOME', t('Home', 'বাসা')]]} onChange={(v) => aud('place', v || null)} />
                <label className="f"><span>{t('New users: first N days (empty = all)', 'নতুন ইউজার: প্রথম N দিন (ফাঁকা = সবাই)')}</span><input className="input" type="number" value={p.audience.newDays ?? ''} onChange={(e) => aud('newDays', e.target.value ? Number(e.target.value) : null)} /></label>
                <label className="f"><span>{t('App version from', 'অ্যাপ সংস্করণ থেকে')}</span><input className="input" placeholder="1.4.3" value={p.audience.minVersion ?? ''} onChange={(e) => aud('minVersion', e.target.value)} /></label>
                <label className="f"><span>{t('App version up to', 'অ্যাপ সংস্করণ পর্যন্ত')}</span><input className="input" value={p.audience.maxVersion ?? ''} onChange={(e) => aud('maxVersion', e.target.value)} /></label>
              </div>
              <Chips label={t('Religion (none picked = all)', 'ধর্ম (কিছু না বাছলে সবাই)')} all={meta.religions.map((r: any) => [r.code, lx(r.name)])} value={p.audience.religions} onChange={(v) => aud('religions', v)} />
              <Chips label={t('Life stage', 'জীবনের পর্যায়')} all={[['PREGNANT', t('Pregnant', 'গর্ভবতী')], ['POSTPARTUM', t('After birth', 'প্রসবের পর')]]} value={p.audience.lifeStage} onChange={(v) => aud('lifeStage', v)} />
              <Chips label={t('Age band', 'বয়স')} all={meta.ageBands.map((x: string) => [x, x])} value={p.audience.ageBands} onChange={(v) => aud('ageBands', v)} />
              <Chips label={t('BMI band', 'BMI')} all={meta.bmi.map((x: string) => [x, x])} value={p.audience.bmi} onChange={(v) => aud('bmi', v)} />
              <Chips label={t('Health conditions', 'স্বাস্থ্য সমস্যা')} all={(meta.conditions ?? []).map((c: any) => [c.code, lx(c.name)])} value={p.audience.conditions} onChange={(v) => aud('conditions', v)} />
              <Chips label={t('Platform', 'প্ল্যাটফর্ম')} all={meta.platforms.map((x: string) => [x, x])} value={p.audience.platforms} onChange={(v) => aud('platforms', v)} />
              <Chips label={t('Language', 'ভাষা')} all={meta.languages.map((x: string) => [x, x])} value={p.audience.languages} onChange={(v) => aud('languages', v)} />
              <Chips label={t('Used this area', 'এই অংশ ব্যবহার করেছেন')} all={meta.used.map((x: string) => [x, x])} value={p.audience.used} onChange={(v) => aud('used', v)} />
              <Chips label={t('Never used this area', 'এই অংশ কখনো ব্যবহার করেননি')} all={meta.used.map((x: string) => [x, x])} value={p.audience.notUsed} onChange={(v) => aud('notUsed', v)} />
              <label className="f"><span>{t('Test users: account emails, one per line. They get it on their phone in any status ("send to my test device").', 'টেস্ট ইউজার: অ্যাকাউন্টের ইমেইল, প্রতি লাইনে একটি। যেকোনো অবস্থায় তারা ফোনে পান ("আমার টেস্ট ডিভাইসে পাঠান")।')}</span><textarea className="input" value={(p.audience.testers ?? []).join('\n')} onChange={(e) => aud('testers', e.target.value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean))} /></label>
            </div>

            <div className="card">
              <b>4. {t('When and how often', 'কখন ও কতবার')}</b>
              {p.triggers.map((g: any, gi: number) => {
                const sg = (patch: any) => set('triggers', p.triggers.map((x: any, j: number) => (j === gi ? { ...x, ...patch } : x)));
                return (<div key={gi} className="grid" style={{ gridTemplateColumns: '1.4fr 1fr 1fr auto', alignItems: 'end', marginTop: 10 }}>
                  <Sel label={t('Show', 'দেখাবে')} value={g.kind} opts={TRIGGERS.map((x) => [x[0], t(x[1], x[2])])} onChange={(v) => sg({ kind: v, params: {} })} />
                  {g.kind === 'DELAY' && <label className="f"><span>{t('Seconds', 'সেকেন্ড')}</span><input className="input" type="number" value={g.params?.seconds ?? 3} onChange={(e) => sg({ params: { seconds: Number(e.target.value) } })} /></label>}
                  {g.kind === 'NTH_VISIT' && <label className="f"><span>{t('Visit number', 'কততম বার')}</span><input className="input" type="number" value={g.params?.n ?? 2} onChange={(e) => sg({ params: { n: Number(e.target.value) } })} /></label>}
                  {g.kind === 'EVENT' && <Sel label={t('Event', 'ঘটনা')} value={g.params?.event ?? 'app_update'} opts={meta.events.map((x: any) => [x.key, lx(x.name)])} onChange={(v) => sg({ params: { event: v } })} />}
                  {g.kind === 'TIME' && <label className="f"><span>{t('From', 'থেকে')}</span><input className="input" type="time" value={g.params?.from ?? '08:00'} onChange={(e) => sg({ params: { ...g.params, from: e.target.value } })} /></label>}
                  {g.kind === 'TIME' ? <label className="f"><span>{t('To', 'পর্যন্ত')}</span><input className="input" type="time" value={g.params?.to ?? '22:00'} onChange={(e) => sg({ params: { ...g.params, to: e.target.value } })} /></label> : <span />}
                  {g.kind === 'OPEN' && <span />}
                  {p.triggers.length > 1 ? <button className="btn ghost sm" style={{ marginBottom: 14 }} onClick={() => set('triggers', p.triggers.filter((_: any, j: number) => j !== gi))}><Trash2 size={14} /></button> : <span />}
                </div>);
              })}
              <div className="sub" style={{ marginBottom: 12 }}>{t('With more than one rule, all of them must hold (for example: after the 3rd visit and between 8 pm and 10 pm).', 'একাধিক নিয়ম থাকলে সবগুলো মিলতে হবে (যেমন: ৩য় বার এলে এবং রাত ৮টা-১০টার মধ্যে)।')} {p.triggers.length < 3 && <a style={{ cursor: 'pointer', color: 'var(--primary)', fontWeight: 700 }} onClick={() => set('triggers', [...p.triggers, { kind: 'DELAY', params: { seconds: 3 } }])}>{t('Add a rule', 'নিয়ম যোগ')}</a>}</div>
              <div className="grid" style={{ gridTemplateColumns: '1fr 110px 1fr 1fr' }}>
                <Sel label={t('How often', 'কতবার')} value={p.frequency?.kind ?? 'ONCE'} opts={FREQ.map((x) => [x[0], t(x[1], x[2])])} onChange={(v) => set('frequency', { ...p.frequency, kind: v })} />
                {['EVERY_N_DAYS', 'MAX_TOTAL'].includes(p.frequency?.kind) ? <label className="f"><span>N</span><input className="input" type="number" value={p.frequency?.n ?? 1} onChange={(e) => set('frequency', { ...p.frequency, n: Number(e.target.value) })} /></label> : <span />}
                <label className="f"><span>{t('Start (empty = now)', 'শুরু (ফাঁকা = এখনই)')}</span><input className="input" type="datetime-local" value={local(p.startAt)} onChange={(e) => set('startAt', e.target.value ? new Date(e.target.value).toISOString() : null)} /></label>
                <label className="f"><span>{t('End (empty = no end)', 'শেষ (ফাঁকা = শেষ নেই)')}</span><input className="input" type="datetime-local" value={local(p.endAt)} onChange={(e) => set('endAt', e.target.value ? new Date(e.target.value).toISOString() : null)} /></label>
              </div>
            </div>
          </div>

          <div style={{ position: 'sticky', top: 16 }}>
            <div className="row spread" style={{ marginBottom: 8 }}><b>{t('Preview', 'প্রিভিউ')}</b><div className="row" style={{ gap: 6 }}>{(['bn', 'en'] as const).map((l) => <button key={l} className={`chip ${lang === l ? 'on' : ''}`} onClick={() => setLang(l)}>{l === 'bn' ? 'বাংলা' : 'English'}</button>)}</div></div>
            {cur && <Phone step={cur.s} lang={lang} n={Math.min(at, mine.length - 1)} total={mine.length} tour={p.type === 'TOUR'} keys={keys} onStep={setAt} />}
          </div>
        </div>)}
    </>
  );
}

/** Where each element sits on the preview phone (rough places; the real app points at the real widget). */
const SPOT: Record<string, [number, number]> = { 'home.done': [72, 47], 'home.score': [50, 26], 'home.bell': [88, 7], 'home.daylist': [50, 66], 'home.add': [86, 82], 'plan.new': [80, 12], 'companion.input': [50, 86], 'companion.menu': [90, 7], 'profile.settings': [50, 60], 'meds.add': [84, 82], 'finance.add': [50, 80] };
const rich = (s: string) => s.split('\n').map((line, i) => {
  const li = line.startsWith('- '), parts = (li ? line.slice(2) : line).split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^)]+\))/g).map((x, j) => (x.startsWith('**') ? <b key={j}>{x.slice(2, -2)}</b> : x.startsWith('[') ? <u key={j} style={{ color: '#5B3FA6' }}>{x.slice(1, x.indexOf(']'))}</u> : x));
  return <div key={i} style={li ? { paddingLeft: 12, textIndent: -10 } : undefined}>{li && '• '}{parts}</div>;
});

function Phone({ step, lang, n, total, tour, keys, onStep }: { step: any; lang: 'bn' | 'en'; n: number; total: number; tour: boolean; keys: any[]; onStep: (n: number) => void }) {
  const L = (v: any) => v?.[lang] || v?.bn || v?.en || '';
  const kind = step.kind, w = step.style?.size === 'S' ? 200 : step.style?.size === 'L' ? 264 : 236;
  const spot = SPOT[step.uiKey] ?? [50, 50];
  const media = step.mediaAssetId ? (step.mediaAssetId.startsWith('pose:') ? <div style={{ width: 64, height: 64, borderRadius: 32, background: '#EFE8FC', margin: '0 auto 8px', display: 'grid', placeItems: 'center', fontSize: 11, color: '#5B3FA6' }}>{step.mediaAssetId.slice(5)}</div> : /\.(png|jpe?g|webp|gif)(\?|$)/i.test(step.mediaAssetId) ? <img src={step.mediaAssetId} alt="" style={{ width: '100%', maxHeight: 110, objectFit: 'cover', borderRadius: 12, marginBottom: 8 }} /> : <div style={{ height: 70, borderRadius: 12, background: '#EFE8FC', marginBottom: 8, display: 'grid', placeItems: 'center', fontSize: 11, color: '#5B3FA6' }}>{/\.(json|lottie)(\?|$)/i.test(step.mediaAssetId) ? 'Lottie animation' : 'Video'}</div>) : null;
  const buttons = (step.buttons ?? []).filter((b: any) => L(b.label));
  const body = (
    <div style={{ color: '#26212F', fontSize: 12.5, lineHeight: 1.45 }}>
      {media}
      {L(step.content.title) && <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>{L(step.content.title)}</div>}
      <div style={{ color: '#5E5470' }}>{rich(L(step.content.body))}</div>
      {tour && <div style={{ display: 'flex', gap: 4, justifyContent: 'center', margin: '10px 0 2px' }}>{Array.from({ length: total }, (_, i) => <i key={i} onClick={() => onStep(i)} style={{ width: i === n ? 14 : 6, height: 6, borderRadius: 3, background: i === n ? '#111' : '#D3C9E6', cursor: 'pointer' }} />)}</div>}
      <div style={{ display: 'flex', gap: 6, marginTop: 10, flexDirection: buttons.length === 2 && kind !== 'TIP' ? 'row-reverse' : 'column' }}>
        {buttons.map((b: any, i: number) => <div key={i} style={{ flex: 1, textAlign: 'center', padding: '8px 10px', borderRadius: 999, fontWeight: 700, background: b.primary ? '#111' : '#F4F0FB', color: b.primary ? '#fff' : '#26212F' }}>{L(b.label)}</div>)}
        {tour && !buttons.length && <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span style={{ color: '#5E5470' }}>{n > 0 ? (lang === 'bn' ? 'পেছনে' : 'Back') : (lang === 'bn' ? 'বাদ দিন' : 'Skip')}</span><span style={{ background: '#111', color: '#fff', padding: '6px 16px', borderRadius: 999 }}>{n === total - 1 ? (lang === 'bn' ? 'শেষ' : 'Done') : (lang === 'bn' ? 'পরের' : 'Next')}</span></div>}
      </div>
    </div>);
  const box: React.CSSProperties = { position: 'absolute', background: '#fff', padding: 14, boxShadow: '0 8px 30px #0003' };
  return (
    <div style={{ width: 300, height: 610, borderRadius: 36, border: '8px solid #18141F', background: '#FBF9FE', position: 'relative', overflow: 'hidden', margin: '0 auto' }}>
      <div style={{ padding: 16 }}>
        <div style={{ height: 14, width: 110, background: '#E7E0F3', borderRadius: 7 }} />
        <div style={{ height: 96, background: '#EFE8FC', borderRadius: 20, marginTop: 16 }} />
        <div style={{ height: 120, background: '#fff', border: '1px solid #E7E0F3', borderRadius: 20, marginTop: 12 }} />
        {[0, 1, 2].map((i) => <div key={i} style={{ height: 46, background: '#fff', border: '1px solid #E7E0F3', borderRadius: 14, marginTop: 10 }} />)}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 52, background: '#fff', borderTop: '1px solid #E7E0F3' }} />
      {kind !== 'BANNER' && <div style={{ position: 'absolute', inset: 0, background: '#18141F80' }} />}
      {kind === 'MODAL' && <div style={{ ...box, width: w, left: '50%', top: '50%', transform: 'translate(-50%,-50%)', borderRadius: 20 }}>{body}</div>}
      {kind === 'SHEET' && <div style={{ ...box, left: 0, right: 0, bottom: 0, borderRadius: '24px 24px 0 0', paddingBottom: 22 }}><div style={{ width: 36, height: 4, borderRadius: 2, background: '#D3C9E6', margin: '0 auto 10px' }} />{body}</div>}
      {kind === 'BANNER' && <div style={{ ...box, left: 10, right: 10, top: 10, borderRadius: 16 }}>{body}</div>}
      {kind === 'FULL' && <div style={{ ...box, inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 24 }}>{body}</div>}
      {kind === 'TIP' && (<>
        <div style={{ position: 'absolute', left: `${spot[0]}%`, top: `${spot[1]}%`, width: 56, height: 36, transform: 'translate(-50%,-50%)', borderRadius: 14, border: '2px solid #fff', boxShadow: '0 0 0 3px #9B7FE6', background: '#ffffff30' }} />
        <div style={{ ...box, width: 220, left: `clamp(8px, calc(${spot[0]}% - 110px), 64px)`, ...(spot[1] > 55 ? { bottom: `${100 - spot[1] + 6}%` } : { top: `${spot[1] + 6}%` }), borderRadius: 16 }}>{body}</div>
        {!step.uiKey && <div style={{ position: 'absolute', left: 8, right: 8, top: 8, background: '#FFF1CC', borderRadius: 10, padding: 8, fontSize: 12 }}>{t('Pick the element it points at.', 'কোন অংশ দেখাবে তা বাছুন।')}</div>}
        {!!step.uiKey && !keys.some((k) => k.key === step.uiKey) && <div style={{ position: 'absolute', left: 8, right: 8, top: 8, background: '#FBE3E8', borderRadius: 10, padding: 8, fontSize: 12 }}>{t('That element is not on the chosen pages.', 'এই অংশটি বাছাই করা পেজে নেই।')}</div>}
      </>)}
    </div>
  );
}

function Results({ id, p, busy, onWinner }: { id: string; p: any; busy: boolean; onWinner: (v: string | null) => void }) {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useLoad<any>(`/admin/popups/${id}/results?days=${days}`, [days]);
  const vs = Object.entries<any>(data?.variants ?? {});
  return (
    <div className="card">
      <div className="row spread" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <b>{t('Results', 'ফলাফল')}</b>
        <div className="row" style={{ gap: 6 }}>{[7, 30, 90].map((d) => <button key={d} className={`chip ${days === d ? 'on' : ''}`} onClick={() => setDays(d)}>{d} {t('days', 'দিন')}</button>)}<button className="btn ghost sm" onClick={reload}>{t('Refresh', 'রিফ্রেশ')}</button></div>
      </div>
      {error && <div className="err">{error}</div>}
      {data && !vs.length && <div className="sub">{t('Nobody has seen it yet. Phones send their events within a minute of showing it.', 'এখনো কেউ দেখেননি। দেখানোর এক মিনিটের মধ্যে ফোন থেকে তথ্য আসে।')}</div>}
      {vs.map(([k, v]) => (
        <div key={k} style={{ marginBottom: 20 }}>
          <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            {vs.length > 1 || p.abTest ? <b>{t('Version', 'সংস্করণ')} {k}</b> : null}
            <span className="pill">{t('Seen by', 'দেখেছেন')} {v.shown}</span><span className="pill ok">{t('Finished', 'শেষ করেছেন')} {v.done}</span><span className="pill warn">{t('Closed early', 'আগেই বন্ধ')} {v.closedEarly}</span>
            {p.abTest && (data.winner === k ? <span className="pill info">{t('Winner: the only version now', 'বিজয়ী: এখন একমাত্র সংস্করণ')}</span> : <button className="btn sm soft" disabled={busy} onClick={() => confirm(t(`Make version ${k} the only version?`, `সংস্করণ ${k}-কে একমাত্র সংস্করণ করবেন?`)) && onWinner(k)}>{t('Make this the only version', 'এটিকেই একমাত্র করুন')}</button>)}
          </div>
          {v.steps.map((c: number, i: number) => (
            <div key={i} className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 6 }}>
              <span className="sub" style={{ width: 64 }}>{t('Step', 'ধাপ')} {i + 1}</span>
              <div className="bar" style={{ flex: 1, height: 18 }}><i style={{ width: `${v.shown ? Math.round((c / v.shown) * 100) : 0}%` }} /></div>
              <span style={{ width: 90, textAlign: 'right' }}>{c} · {v.shown ? Math.round((c / v.shown) * 100) : 0}%</span>
            </div>))}
          {!!Object.keys(v.buttons).length && <div className="sub" style={{ marginTop: 6 }}>{t('Button taps', 'বোতামে চাপ')}: {Object.entries<number>(v.buttons).map(([b, c]) => `${b} ${c}`).join(' · ')}</div>}
        </div>))}
      {p.abTest && data?.winner && <button className="btn ghost sm" disabled={busy} onClick={() => onWinner(null)}>{t('Run the test again (no winner)', 'আবার পরীক্ষা চালান (বিজয়ী নেই)')}</button>}
    </div>
  );
}
