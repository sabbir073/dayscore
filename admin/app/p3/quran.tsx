'use client';

import { CheckCircle2, ShieldCheck, Upload } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, StatusPill, lx, t, useLoad, when } from '@/lib/ui';

/**
 * Quran CMS (Phase 3 Part 3): sources with licences and two-reviewer approval, word-by-word fixes, the user correction
 * queue, tafsir notes, display defaults, content of the day and the text integrity check. The app never edits scripture:
 * every change here is reviewed and logged.
 */
type Toast = (s: string) => void;
const TABS = [['sources', 'Sources', 'উৎস'], ['words', 'Word by word', 'শব্দে শব্দে'], ['edits', 'Pending fixes', 'অপেক্ষমাণ সংশোধন'], ['reports', 'User reports', 'ব্যবহারকারীর রিপোর্ট'], ['tafsir', 'Tafsir notes', 'তাফসির নোট'], ['display', 'Display and schedule', 'প্রদর্শন ও সূচি']] as const;

const run = async (toast: Toast, f: () => Promise<any>, ok: string, after?: () => void) => {
  try { const r = await f(); toast(typeof r?.status === 'string' ? `${ok} (${r.status.toLowerCase()}, ${r.approvals ?? ''})` : ok); after?.(); } catch (e: any) { toast(e.message); }
};

export function QuranPage({ toast }: { toast: Toast }) {
  const [tab, setTab] = useState<string>('sources');
  const { data, reload } = useLoad<any>('/admin/quran');
  return (
    <>
      <Header title={t('Quran', 'কুরআন')} sub={t('Every text, translation, word meaning, reciter and note needs a licence, a source and two approvals (faith reviewer or super admin) before it counts as reviewed.', 'প্রতিটি লেখা, অনুবাদ, শব্দার্থ, ক্বারী ও নোটের লাইসেন্স, উৎস ও দুইজনের অনুমোদন (ধর্মীয় যাচাইকারী বা সুপার অ্যাডমিন) লাগে।')}>
        <button className="btn ghost" onClick={() => run(toast, () => api('/admin/quran/integrity', 'POST'), t('Integrity checked', 'যাচাই সম্পন্ন'), reload)}><ShieldCheck size={16} /> {t('Check text now', 'এখন লেখা যাচাই')}</button>
      </Header>
      {data && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <Stat k={t('Arabic text', 'আরবি লেখা')} v={data.editions.find((e: any) => e.isDefault)?.ayahCount ?? 0} sub={(() => { const e = data.editions.find((x: any) => x.isDefault); return e ? `${e.lastCheckOk === false ? '⚠ ' : ''}${t('checked', 'যাচাই')} ${when(e.lastCheckAt)}` : ''; })()} />
          <Stat k={t('Words', 'শব্দ')} v={data.words} />
          <Stat k={t('Open reports', 'খোলা রিপোর্ট')} v={data.openReports} />
          <Stat k={t('Fixes waiting', 'অপেক্ষমাণ সংশোধন')} v={data.pendingEdits} />
        </div>
      )}
      <div className="row" style={{ marginBottom: 16 }}>{TABS.map(([k, en, bn]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t(en, bn)}</button>)}</div>
      {tab === 'sources' && data && <Sources d={data} toast={toast} reload={reload} />}
      {tab === 'words' && <Words toast={toast} />}
      {tab === 'edits' && <Edits toast={toast} reload={reload} />}
      {tab === 'reports' && <Reports toast={toast} reload={reload} />}
      {tab === 'tafsir' && <Tafsir toast={toast} />}
      {tab === 'display' && data && <Display d={data} toast={toast} reload={reload} />}
    </>
  );
}

function Stat({ k, v, sub }: { k: string; v: any; sub?: string }) {
  return <div className="card"><div className="sub">{k}</div><div style={{ fontSize: 26, fontWeight: 800 }}>{v}</div>{sub && <div className="sub">{sub}</div>}</div>;
}

function Approvals({ a }: { a: any }) {
  const n = Array.isArray(a) ? a.length : 0;
  return <span className="sub">{n}/2 {t('approvals', 'অনুমোদন')}</span>;
}

function Sources({ d, toast, reload }: { d: any; toast: Toast; reload: () => void }) {
  const [imp, setImp] = useState<string | null>(null);
  const approve = (kind: string, id: string) => run(toast, () => api(`/admin/quran/${kind}/${id}/approve`, 'POST'), t('Approved', 'অনুমোদিত'), reload);
  const patch = (kind: string, id: string, body: any) => run(toast, () => api(`/admin/quran/${kind}/${id}`, 'PATCH', body), t('Saved', 'সেভ হয়েছে'), reload);
  const Section = ({ title, kind, rows, extra }: { title: string; kind: string; rows: any[]; extra?: (r: any) => React.ReactNode }) => (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="row spread"><h3 style={{ margin: 0 }}>{title}</h3><button className="btn soft sm" onClick={() => setImp(kind)}><Upload size={14} /> {t('Import', 'ইমপোর্ট')}</button></div>
      <div className="tablewrap"><table><thead><tr><th>{t('Name', 'নাম')}</th><th>{t('Source and licence', 'উৎস ও লাইসেন্স')}</th><th>{t('Status', 'অবস্থা')}</th><th /></tr></thead><tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><b>{lx(r.name)}</b><div className="sub">{r.id}{r.language ? ` · ${r.language}` : ''}{r.count ? ` · ${r.count}` : ''}{r.ayahCount ? ` · ${r.ayahCount}` : ''}</div></td>
            <td style={{ whiteSpace: 'normal' }}><div>{r.source}</div><div className="sub">{r.licence || <span className="pill bad">{t('no licence', 'লাইসেন্স নেই')}</span>}</div></td>
            <td><StatusPill v={r.status} /> <Approvals a={r.approvals} />{r.isDefault && <span className="pill ok" style={{ marginLeft: 6 }}>{t('default', 'ডিফল্ট')}</span>}</td>
            <td><div className="row" style={{ justifyContent: 'flex-end' }}>
              {extra?.(r)}
              {r.status !== 'PUBLISHED' && <button className="btn sm" onClick={() => approve(kind, r.id)}><CheckCircle2 size={14} /> {t('Approve', 'অনুমোদন')}</button>}
            </div></td>
          </tr>
        ))}
      </tbody></table></div>
    </div>
  );
  return (
    <>
      <Section title={t('Arabic text editions', 'আরবি লেখার সংস্করণ')} kind="editions" rows={d.editions} extra={(r) => !r.isDefault && r.status === 'PUBLISHED' && <button className="btn ghost sm" onClick={() => run(toast, () => api(`/admin/quran/editions/${r.id}/default`, 'POST'), t('Now served', 'এখন এটি দেখানো হচ্ছে'), reload)}>{t('Make default', 'ডিফল্ট করুন')}</button>} />
      <Section title={t('Translations', 'অনুবাদ')} kind="translations" rows={d.translations} extra={(r) => (<>
        <button className="btn ghost sm" onClick={() => patch('translations', r.id, { enabled: !r.enabled })}>{r.enabled ? t('Turn off', 'বন্ধ') : t('Turn on', 'চালু')}</button>
        {!r.isDefault && <button className="btn ghost sm" onClick={() => patch('translations', r.id, { isDefault: true })}>{t('Default for', 'ডিফল্ট')} {r.language}</button>}
      </>)} />
      <Section title={t('Word-by-word sets', 'শব্দে শব্দে সেট')} kind="word-sets" rows={d.wordSets} />
      <Section title={t('Reciters', 'ক্বারী')} kind="reciters" rows={d.reciters} extra={(r) => (<>
        <button className="btn ghost sm" onClick={() => patch('reciters', r.id, { enabled: !r.enabled })}>{r.enabled ? t('Turn off', 'বন্ধ') : t('Turn on', 'চালু')}</button>
        {!r.isDefault && <button className="btn ghost sm" onClick={() => patch('reciters', r.id, { isDefault: true })}>{t('Default', 'ডিফল্ট')}</button>}
      </>)} />
      {imp && <Import kind={imp} toast={toast} onClose={() => setImp(null)} onDone={() => { setImp(null); reload(); }} />}
    </>
  );
}

function Import({ kind, toast, onClose, onDone }: { kind: string; toast: Toast; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ id: '', en: '', bn: '', language: 'bn', translator: '', source: '', sourceUrl: '', licence: '', format: 'pipe', baseUrl: '', content: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const file = async (e: React.ChangeEvent<HTMLInputElement>) => { const x = e.target.files?.[0]; if (x) set('content', await x.text()); };
  const go = async () => {
    setBusy(true);
    const body: any = { id: f.id, name: { en: f.en || f.id, bn: f.bn || f.en || f.id }, source: f.source, sourceUrl: f.sourceUrl, licence: f.licence };
    if (kind === 'translations') Object.assign(body, { language: f.language, translator: f.translator });
    if (kind === 'reciters') body.baseUrl = f.baseUrl; else { body.format = f.format; body.content = kind === 'word-sets' ? JSON.parse(f.content || '[]') : f.content; }
    try { const r = await api(`/admin/quran/${kind}`, 'POST', body); toast(`${t('Imported as draft', 'খসড়া হিসেবে ইমপোর্ট হয়েছে')}: ${JSON.stringify(r)}`); onDone(); } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  const F = (k: string, label: string) => <label className="f"><span>{label}</span><input className="input" value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>;
  return (
    <Drawer title={`${t('Import', 'ইমপোর্ট')} · ${kind}`} onClose={onClose}>
      <div className="sub" style={{ marginBottom: 12 }}>{t('Imports start as a draft. The ayah count is checked against all 114 surahs; text editions also get a checksum. Two reviewers must approve before the app uses it.', 'ইমপোর্ট খসড়া হিসেবে শুরু হয়। ১১৪টি সূরার আয়াত সংখ্যা মেলানো হয়; আরবি লেখার চেকসাম রাখা হয়। অ্যাপে আসতে দুইজনের অনুমোদন লাগে।')}</div>
      {F('id', t('Id (lowercase, e.g. bn-taisirul)', 'আইডি (ছোট হাতের, যেমন bn-taisirul)'))}
      <div className="row">{F('en', t('Name (English)', 'নাম (ইংরেজি)'))}{F('bn', t('Name (Bangla)', 'নাম (বাংলা)'))}</div>
      {kind === 'translations' && <div className="row">{F('language', t('Language code', 'ভাষা কোড'))}{F('translator', t('Translator', 'অনুবাদক'))}</div>}
      {F('source', t('Source', 'উৎস'))}{F('sourceUrl', t('Source URL', 'উৎসের লিংক'))}{F('licence', t('Licence (required to publish)', 'লাইসেন্স (প্রকাশের জন্য আবশ্যক)'))}
      {kind === 'reciters' ? F('baseUrl', t('Audio URL pattern, e.g. https://everyayah.com/data/Name/{sss}{aaa}.mp3', 'অডিও লিংকের ধরন, যেমন https://everyayah.com/data/Name/{sss}{aaa}.mp3')) : (<>
        {kind !== 'word-sets' && <label className="f"><span>{t('Format', 'ফরম্যাট')}</span><select className="input" value={f.format} onChange={(e) => set('format', e.target.value)}><option value="pipe">surah|ayah|text</option><option value="json">JSON [{'{'}surah, ayah, text{'}'}]</option></select></label>}
        <label className="f"><span>{kind === 'word-sets' ? 'JSON [{surah, ayah, position, arabic, translit, bn, en, root, lemma}]' : t('File or pasted text', 'ফাইল বা পেস্ট করা লেখা')}</span><input type="file" onChange={file} /></label>
        <textarea className="input" value={f.content.slice(0, 5000)} onChange={(e) => set('content', e.target.value)} placeholder="1|1|..." />
        <div className="sub">{f.content.length.toLocaleString()} {t('characters', 'অক্ষর')}</div>
      </>)}
      <button className="btn" style={{ marginTop: 12 }} disabled={busy || !f.id} onClick={go}>{t('Import as draft', 'খসড়া হিসেবে ইমপোর্ট')}</button>
    </Drawer>
  );
}

function Words({ toast }: { toast: Toast }) {
  const [q, setQ] = useState({ surah: '1', ayah: '', q: '', field: 'bn' });
  const [path, setPath] = useState<string | null>('/admin/quran/words?surah=1');
  const { data } = useLoad<any[]>(path);
  const [edit, setEdit] = useState<any>(null);
  const [bulk, setBulk] = useState({ field: 'bn', find: '', replace: '', surah: '', reason: '' });
  const search = () => setPath(`/admin/quran/words?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as any)}`);
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <input className="input" style={{ width: 90 }} placeholder={t('Surah', 'সূরা')} value={q.surah} onChange={(e) => setQ({ ...q, surah: e.target.value })} />
          <input className="input" style={{ width: 90 }} placeholder={t('Ayah', 'আয়াত')} value={q.ayah} onChange={(e) => setQ({ ...q, ayah: e.target.value })} />
          <input className="input" style={{ flex: 1, width: 'auto' }} placeholder={t('Find text', 'লেখা খুঁজুন')} value={q.q} onChange={(e) => setQ({ ...q, q: e.target.value })} />
          <select className="input" style={{ width: 120 }} value={q.field} onChange={(e) => setQ({ ...q, field: e.target.value })}>{['bn', 'en', 'translit', 'arabic', 'root'].map((x) => <option key={x}>{x}</option>)}</select>
          <button className="btn" onClick={search}>{t('Search', 'খুঁজুন')}</button>
        </div>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="tablewrap"><table><thead><tr><th>#</th><th>{t('Arabic', 'আরবি')}</th><th>{t('Pronunciation', 'উচ্চারণ')}</th><th>বাংলা</th><th>English</th><th>{t('Root', 'ধাতু')}</th><th /></tr></thead><tbody>
          {(data ?? []).map((w) => (
            <tr key={w.id}>
              <td>{w.surah}:{w.ayah}:{w.position}</td><td dir="rtl" style={{ fontSize: 20 }}>{w.arabic}</td><td>{w.translit}</td><td>{w.bn}</td><td>{w.en}</td><td dir="rtl">{w.root}</td>
              <td><button className="btn ghost sm" onClick={() => setEdit({ ...w, reason: '' })}>{t('Fix', 'সংশোধন')}</button></td>
            </tr>
          ))}
        </tbody></table></div>
      </div>
      <div className="card">
        <h3>{t('Bulk find and fix', 'একসাথে খুঁজে সংশোধন')}</h3>
        <div className="sub" style={{ marginBottom: 8 }}>{t('Creates one pending fix per matching word; each needs two approvals.', 'প্রতিটি মিলে যাওয়া শব্দে একটি অপেক্ষমাণ সংশোধন হবে; প্রতিটিতে দুইজনের অনুমোদন লাগবে।')}</div>
        <div className="row">
          <select className="input" style={{ width: 120 }} value={bulk.field} onChange={(e) => setBulk({ ...bulk, field: e.target.value })}>{['bn', 'en', 'translit'].map((x) => <option key={x}>{x}</option>)}</select>
          <input className="input" style={{ flex: 1, width: 'auto' }} placeholder={t('Find', 'খুঁজুন')} value={bulk.find} onChange={(e) => setBulk({ ...bulk, find: e.target.value })} />
          <input className="input" style={{ flex: 1, width: 'auto' }} placeholder={t('Replace with', 'বদলে দিন')} value={bulk.replace} onChange={(e) => setBulk({ ...bulk, replace: e.target.value })} />
          <input className="input" style={{ width: 90 }} placeholder={t('Surah', 'সূরা')} value={bulk.surah} onChange={(e) => setBulk({ ...bulk, surah: e.target.value })} />
          <button className="btn" disabled={!bulk.find} onClick={() => run(toast, () => api('/admin/quran/words/bulk', 'POST', { ...bulk, surah: bulk.surah ? Number(bulk.surah) : undefined }), t('Fixes created', 'সংশোধন তৈরি হয়েছে'))}>{t('Create fixes', 'সংশোধন তৈরি')}</button>
        </div>
      </div>
      {edit && (
        <Drawer title={`${t('Fix word', 'শব্দ সংশোধন')} ${edit.surah}:${edit.ayah}:${edit.position}`} onClose={() => setEdit(null)}>
          <div dir="rtl" style={{ fontSize: 36, textAlign: 'center', marginBottom: 12 }}>{edit.arabic}</div>
          {['translit', 'bn', 'en', 'root', 'lemma'].map((k) => <label key={k} className="f"><span>{k}</span><input className="input" value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>)}
          <label className="f"><span>{t('Reason and reference', 'কারণ ও সূত্র')}</span><input className="input" value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} /></label>
          <div className="sub" style={{ marginBottom: 8 }}>{t('The Arabic word itself cannot be edited here. The fix needs two approvals from people other than you.', 'আরবি শব্দটি এখানে বদলানো যায় না। এই সংশোধনে আপনি ছাড়া আরও দুইজনের অনুমোদন লাগবে।')}</div>
          <button className="btn" onClick={() => run(toast, () => api(`/admin/quran/words/${edit.id}/edit`, 'POST', { translit: edit.translit, bn: edit.bn, en: edit.en, root: edit.root, lemma: edit.lemma, reason: edit.reason, reportId: edit.reportId }), t('Sent for approval', 'অনুমোদনে পাঠানো হয়েছে'), () => setEdit(null))}>{t('Propose fix', 'সংশোধন প্রস্তাব')}</button>
        </Drawer>
      )}
    </>
  );
}

function Edits({ toast, reload }: { toast: Toast; reload: () => void }) {
  const { data, reload: again } = useLoad<any[]>('/admin/quran/edits');
  const done = () => { again(); reload(); };
  return (
    <div className="card">
      {!data?.length && <div className="sub">{t('No fixes waiting.', 'কোনো সংশোধন অপেক্ষায় নেই।')}</div>}
      {!!data?.length && <div className="tablewrap"><table><thead><tr><th>{t('Word', 'শব্দ')}</th><th>{t('Before', 'আগে')}</th><th>{t('After', 'পরে')}</th><th>{t('Reason', 'কারণ')}</th><th /></tr></thead><tbody>
        {data.map((e) => (
          <tr key={e.id}>
            <td>{e.word ? `${e.word.surah}:${e.word.ayah}:${e.word.position}` : '—'} <span dir="rtl">{e.word?.arabic}</span></td>
            <td style={{ whiteSpace: 'normal' }}>{Object.entries(e.before ?? {}).map(([k, v]) => <div key={k}><span className="sub">{k}</span> {String(v)}</div>)}</td>
            <td style={{ whiteSpace: 'normal' }}>{Object.entries(e.after ?? {}).map(([k, v]) => <div key={k}><span className="sub">{k}</span> <b>{String(v)}</b></div>)}</td>
            <td style={{ whiteSpace: 'normal' }}>{e.reason}<div><Approvals a={e.approvals} /></div></td>
            <td><div className="row">
              <button className="btn sm" onClick={() => run(toast, () => api(`/admin/quran/edits/${e.id}/approve`, 'POST'), t('Approved', 'অনুমোদিত'), done)}>{t('Approve', 'অনুমোদন')}</button>
              <button className="btn ghost sm" onClick={() => { const reason = prompt(t('Why reject?', 'কেন বাতিল?')) ?? ''; run(toast, () => api(`/admin/quran/edits/${e.id}/reject`, 'POST', { reason }), t('Rejected', 'বাতিল'), done); }}>{t('Reject', 'বাতিল')}</button>
            </div></td>
          </tr>
        ))}
      </tbody></table></div>}
    </div>
  );
}

function Reports({ toast, reload }: { toast: Toast; reload: () => void }) {
  const [status, setStatus] = useState('OPEN');
  const { data, reload: again } = useLoad<any[]>(`/admin/quran/reports?status=${status}`);
  const done = () => { again(); reload(); };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>{['OPEN', 'ACCEPTED', 'REJECTED'].map((s) => <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s.toLowerCase()}</button>)}</div>
      {!data?.length && <div className="card sub">{t('Nothing here.', 'এখানে কিছু নেই।')}</div>}
      {data?.map((g) => (
        <div key={g.key} className="card" style={{ marginBottom: 12 }}>
          <div className="row spread"><b>{g.key}</b><span className="sub">{g.count} {t('reports', 'রিপোর্ট')} · {g.kinds.join(', ').toLowerCase()}</span></div>
          {g.items.map((r: any) => (
            <div key={r.id} className="row spread" style={{ borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 8 }}>
              <div><span className="pill">{r.kind.toLowerCase()}</span> {r.message || <span className="sub">{t('(no message)', '(বার্তা নেই)')}</span>} <span className="sub">{when(r.createdAt)}</span>{r.reason && <div className="sub">{r.reason}</div>}</div>
              {status === 'OPEN' && <div className="row">
                <button className="btn sm" onClick={() => run(toast, () => api(`/admin/quran/reports/${r.id}/accept`, 'POST', { reason: prompt(t('What was fixed? (shown to the user)', 'কী ঠিক করা হলো? (ব্যবহারকারী দেখবেন)')) ?? '' }), t('Accepted', 'গৃহীত'), done)}>{t('Fixed', 'ঠিক করা হয়েছে')}</button>
                <button className="btn ghost sm" onClick={() => { const reason = prompt(t('Why is it not a mistake? (shown to the user)', 'কেন এটি ভুল নয়? (ব্যবহারকারী দেখবেন)')); if (reason) run(toast, () => api(`/admin/quran/reports/${r.id}/reject`, 'POST', { reason }), t('Closed', 'বন্ধ'), done); }}>{t('Not a mistake', 'ভুল নয়')}</button>
              </div>}
            </div>
          ))}
        </div>
      ))}
      <div className="sub">{t('To fix a word meaning, open Word by word, search the surah and ayah, and propose a fix; the report closes when the fix is approved.', 'শব্দার্থ ঠিক করতে "শব্দে শব্দে" খুলে সূরা ও আয়াত খুঁজে সংশোধন প্রস্তাব করুন।')}</div>
    </>
  );
}

function Tafsir({ toast }: { toast: Toast }) {
  const [surah, setSurah] = useState('112');
  const { data, reload } = useLoad<any[]>(`/admin/quran/tafsir?surah=${surah}`);
  const [edit, setEdit] = useState<any>(null);
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="input" style={{ width: 100 }} value={surah} onChange={(e) => setSurah(e.target.value)} placeholder={t('Surah', 'সূরা')} />
        <button className="btn soft" onClick={() => setEdit({ surah: Number(surah), ayah: 1, text: { bn: '', en: '' }, source: '' })}>{t('New note', 'নতুন নোট')}</button>
      </div>
      <div className="card">
        <div className="tablewrap"><table><thead><tr><th>{t('Ayah', 'আয়াত')}</th><th>{t('Note', 'নোট')}</th><th>{t('Status', 'অবস্থা')}</th><th /></tr></thead><tbody>
          {(data ?? []).map((n) => (
            <tr key={n.id}>
              <td>{n.surah}:{n.ayah}</td>
              <td style={{ whiteSpace: 'normal', maxWidth: 520 }}>{lx(n.text)}<div className="sub">{n.source}</div></td>
              <td><StatusPill v={n.status} /> <Approvals a={n.approvals} /></td>
              <td><div className="row">
                <button className="btn ghost sm" onClick={() => setEdit(n)}>{t('Edit', 'সম্পাদনা')}</button>
                {n.status !== 'PUBLISHED' && <button className="btn sm" onClick={() => run(toast, () => api(`/admin/quran/tafsir/${n.id}/approve`, 'POST'), t('Approved', 'অনুমোদিত'), reload)}>{t('Approve', 'অনুমোদন')}</button>}
              </div></td>
            </tr>
          ))}
        </tbody></table></div>
      </div>
      {edit && (
        <Drawer title={`${t('Tafsir note', 'তাফসির নোট')} ${edit.surah}:${edit.ayah}`} onClose={() => setEdit(null)}>
          <div className="row"><label className="f"><span>{t('Surah', 'সূরা')}</span><input className="input" value={edit.surah} onChange={(e) => setEdit({ ...edit, surah: Number(e.target.value) })} /></label><label className="f"><span>{t('Ayah', 'আয়াত')}</span><input className="input" value={edit.ayah} onChange={(e) => setEdit({ ...edit, ayah: Number(e.target.value) })} /></label></div>
          <label className="f"><span>বাংলা</span><textarea className="input" value={edit.text?.bn ?? ''} onChange={(e) => setEdit({ ...edit, text: { ...edit.text, bn: e.target.value } })} /></label>
          <label className="f"><span>English</span><textarea className="input" value={edit.text?.en ?? ''} onChange={(e) => setEdit({ ...edit, text: { ...edit.text, en: e.target.value } })} /></label>
          <label className="f"><span>{t('Source (required)', 'উৎস (আবশ্যক)')}</span><input className="input" value={edit.source ?? ''} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /></label>
          <div className="sub" style={{ marginBottom: 8 }}>{t('Saving sends the note back to draft until two reviewers approve it.', 'সেভ করলে নোটটি খসড়ায় ফিরে যাবে, দুইজন অনুমোদন না দেওয়া পর্যন্ত।')}</div>
          <button className="btn" onClick={() => run(toast, () => api('/admin/quran/tafsir', 'POST', { surah: edit.surah, ayah: edit.ayah, text: edit.text, source: edit.source }), t('Saved', 'সেভ হয়েছে'), () => { setEdit(null); reload(); })}>{t('Save', 'সেভ')}</button>
        </Drawer>
      )}
    </>
  );
}

function Display({ d, toast, reload }: { d: any; toast: Toast; reload: () => void }) {
  const [v, setV] = useState<any>({ view: 'ayah', fontSize: 26, translation: 'auto', wordByWord: true, ...d.display });
  const [s, setS] = useState({ date: new Date().toISOString().slice(0, 10), kind: 'AYAH_OF_DAY', surah: '1', ayah: '1', bn: '', en: '' });
  return (
    <div className="grid g2">
      <div>
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>{t('Reader defaults', 'রিডারের ডিফল্ট')}</h3>
          <div className="sub" style={{ marginBottom: 8 }}>{t('Used until a person changes their own settings.', 'ব্যবহারকারী নিজে না বদলানো পর্যন্ত এগুলো চলবে।')}</div>
          <div className="row">
            <label className="f"><span>{t('Arabic size', 'আরবির আকার')}</span><input className="input" type="number" min={18} max={44} value={v.fontSize} onChange={(e) => setV({ ...v, fontSize: Number(e.target.value) })} /></label>
            <label className="f"><span>{t('Translation', 'অনুবাদ')}</span><select className="input" value={v.translation} onChange={(e) => setV({ ...v, translation: e.target.value })}>{['auto', 'bn', 'en', 'both', 'none'].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="f"><span>{t('Word by word', 'শব্দে শব্দে')}</span><select className="input" value={String(v.wordByWord)} onChange={(e) => setV({ ...v, wordByWord: e.target.value === 'true' })}><option value="true">on</option><option value="false">off</option></select></label>
          </div>
          <button className="btn" onClick={() => run(toast, () => api('/admin/quran/display', 'POST', v), t('Saved', 'সেভ হয়েছে'), reload)}>{t('Save', 'সেভ')}</button>
        </div>
        <div className="card">
          <h3>{t('Word by word per surah', 'সূরা অনুযায়ী শব্দে শব্দে')}</h3>
          <div className="row" style={{ gap: 6 }}>
            {d.surahs.map((x: any) => <button key={x.number} title={lx(x.name)} className={`chip ${x.wbwEnabled ? 'on' : ''}`} onClick={() => run(toast, () => api(`/admin/quran/surahs/${x.number}`, 'PATCH', { wbwEnabled: !x.wbwEnabled }), `${x.number}: ${x.wbwEnabled ? 'off' : 'on'}`, reload)}>{x.number}</button>)}
          </div>
        </div>
      </div>
      <div className="card">
        <h3>{t('Ayah of the day, surah of the week', 'আজকের আয়াত, সপ্তাহের সূরা')}</h3>
        <label className="f"><span>{t('Date', 'তারিখ')}</span><input className="input" type="date" value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></label>
        <label className="f"><span>{t('Kind', 'ধরন')}</span><select className="input" value={s.kind} onChange={(e) => setS({ ...s, kind: e.target.value })}><option value="AYAH_OF_DAY">{t('Ayah of the day', 'আজকের আয়াত')}</option><option value="SURAH_OF_WEEK">{t('Surah of the week', 'সপ্তাহের সূরা')}</option></select></label>
        <div className="row"><label className="f"><span>{t('Surah', 'সূরা')}</span><input className="input" value={s.surah} onChange={(e) => setS({ ...s, surah: e.target.value })} /></label><label className="f"><span>{t('Ayah', 'আয়াত')}</span><input className="input" value={s.ayah} onChange={(e) => setS({ ...s, ayah: e.target.value })} /></label></div>
        <label className="f"><span>{t('Short note (bn)', 'ছোট নোট (বাংলা)')}</span><input className="input" value={s.bn} onChange={(e) => setS({ ...s, bn: e.target.value })} /></label>
        <label className="f"><span>{t('Short note (en)', 'ছোট নোট (ইংরেজি)')}</span><input className="input" value={s.en} onChange={(e) => setS({ ...s, en: e.target.value })} /></label>
        <button className="btn" onClick={() => run(toast, () => api('/admin/quran/schedule', 'POST', { date: s.date, kind: s.kind, surah: Number(s.surah), ayah: Number(s.ayah), note: s.bn || s.en ? { bn: s.bn, en: s.en } : null }), t('Scheduled', 'নির্ধারিত'), reload)}>{t('Schedule', 'নির্ধারণ')}</button>
        <h3 style={{ marginTop: 16 }}>{t('Coming up', 'সামনে')}</h3>
        {d.schedule.map((x: any) => (
          <div key={x.id} className="row spread" style={{ borderTop: '1px solid var(--border)', padding: '6px 0' }}>
            <span>{x.date.slice(0, 10)} · {x.kind === 'AYAH_OF_DAY' ? t('ayah', 'আয়াত') : t('surah', 'সূরা')} {x.surah}{x.kind === 'AYAH_OF_DAY' ? `:${x.ayah}` : ''}</span>
            <button className="btn ghost sm" onClick={() => run(toast, () => api(`/admin/quran/schedule/${x.id}`, 'DELETE'), t('Removed', 'সরানো হয়েছে'), reload)}>×</button>
          </div>
        ))}
      </div>
    </div>
  );
}
