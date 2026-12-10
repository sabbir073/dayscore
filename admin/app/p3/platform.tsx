'use client';

import { CheckCircle2, FlaskConical, Languages, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, lx, t, useLoad } from '@/lib/ui';

const GOAL: Record<string, [string, string]> = {
  RETENTION_D7: ['Came back after 7 days', '৭ দিন পর ফিরে এসেছে'],
  RETENTION_D30: ['Came back after 30 days', '৩০ দিন পর ফিরে এসেছে'],
  CONVERSION: ['Started a paid plan', 'পেইড প্ল্যান নিয়েছে'],
  TASK_COMPLETION: ['Share of tasks done', 'কাজ শেষের হার'],
};
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/** A/B experiments (Phase 3 M36): arm B gets the feature, arm A does not. Core, health, faith, Quran and child keys cannot be split. */
export function ExperimentsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/experiments');
  const [edit, setEdit] = useState<any | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const res = useLoad<any>(open ? `/admin/experiments/${open}/results` : null, [open]);
  const act = async (path: string, method = 'POST', body?: any) => { try { await api(path, method, body); reload(); res.reload?.(); } catch (e: any) { toast(e.message); } };
  const save = async () => {
    try { await api('/admin/experiments', 'POST', { ...edit, splitPercent: Number(edit.splitPercent) }); setEdit(null); reload(); } catch (e: any) { toast(e.message); }
  };
  const verdict = (v: string) => ({ NEED_MORE: t('Need more people', 'আরও মানুষ দরকার'), B_BETTER: t('B is better', 'B ভালো'), A_BETTER: t('A (without) is better', 'A (ছাড়া) ভালো'), NO_DIFFERENCE: t('No clear difference', 'স্পষ্ট পার্থক্য নেই') } as any)[v] ?? v;
  return (
    <>
      <Header title={t('Experiments', 'পরীক্ষা (A/B)')} sub={t('Split users on one feature key and compare one goal. Arm B gets the feature; arm A does not. Staff always see the feature.', 'একটি ফিচার কী-তে ব্যবহারকারীদের ভাগ করে একটি লক্ষ্য তুলনা করুন। B দল ফিচার পায়, A পায় না। কর্মীরা সবসময় দেখেন।')}>
        <button className="btn" onClick={() => setEdit({ featureKey: '', name: '', hypothesis: '', goal: 'RETENTION_D7', splitPercent: 50 })}><Plus size={16} /> {t('New experiment', 'নতুন পরীক্ষা')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      <div className="card muted" style={{ marginBottom: 12 }}>{t('Core, health, faith, Quran and child features are never split: their meaning must be the same for everyone.', 'মূল, স্বাস্থ্য, ধর্ম, কুরআন ও শিশুর ফিচার কখনো ভাগ হয় না: সবার জন্য অর্থ এক থাকতে হবে।')}</div>
      {data && !data.rows.length && <div className="card"><FlaskConical size={16} /> {t('No experiments yet.', 'এখনো কোনো পরীক্ষা নেই।')}</div>}
      {(data?.rows ?? []).map((e: any) => (
        <div className="card" key={e.id} style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div><b>{e.name}</b> <span className={`pill ${e.status === 'RUNNING' ? 'ok' : e.status === 'STOPPED' ? '' : 'warn'}`}>{e.status}</span>{e.winner && <span className="pill info"> {t('Winner', 'বিজয়ী')}: {e.winner}</span>}
              <div className="muted">{e.featureKey} · {t(GOAL[e.goal]?.[0] ?? e.goal, GOAL[e.goal]?.[1] ?? e.goal)} · B {e.splitPercent}% / A {100 - e.splitPercent}%{e.startedAt ? ` · ${t('since', 'শুরু')} ${new Date(e.startedAt).toLocaleDateString()}` : ''}</div>
              {e.hypothesis && <div className="muted">{e.hypothesis}</div>}
            </div>
            <div className="row" style={{ gap: 6 }}>
              {e.status === 'DRAFT' && <button className="btn sm" onClick={() => act(`/admin/experiments/${e.id}/start`)}><Play size={14} /> {t('Start', 'শুরু')}</button>}
              {e.status === 'RUNNING' && <>
                <button className="btn soft sm" onClick={() => act(`/admin/experiments/${e.id}/stop`, 'POST', { winner: 'B' })}><Square size={14} /> {t('Stop, keep B', 'থামান, B রাখুন')}</button>
                <button className="btn soft sm" onClick={() => act(`/admin/experiments/${e.id}/stop`, 'POST', { winner: 'A' })}>{t('Stop, keep A', 'থামান, A রাখুন')}</button>
              </>}
              {e.startedAt && <button className="btn soft sm" onClick={() => setOpen(open === e.id ? null : e.id)}>{t('Results', 'ফলাফল')}</button>}
              {e.status !== 'RUNNING' && <button className="btn soft sm" onClick={() => confirm(t('Delete this experiment?', 'পরীক্ষাটি মুছবেন?')) && act(`/admin/experiments/${e.id}`, 'DELETE')}><Trash2 size={14} /></button>}
            </div>
          </div>
          {open === e.id && res.data?.results && (() => {
            const r = res.data.results;
            return (
              <div style={{ marginTop: 10 }}>
                <div className="tablewrap"><table>
                  <thead><tr><th>{t('Arm', 'দল')}</th><th>{t('People', 'মানুষ')}</th><th>{t(GOAL[e.goal][0], GOAL[e.goal][1])}</th><th>{t('Still waiting', 'অপেক্ষায়')}</th></tr></thead>
                  <tbody>{r.arms.map((a: any) => <tr key={a.arm}><td><b>{a.arm === 'B' ? t('B · with the feature', 'B · ফিচারসহ') : t('A · without', 'A · ফিচার ছাড়া')}</b></td><td>{a.n}</td><td>{pct(a.value)}{a.hits != null ? ` (${a.hits})` : ''}</td><td>{a.waiting ?? '–'}</td></tr>)}</tbody>
                </table></div>
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  <span className={`pill ${r.verdict === 'B_BETTER' ? 'ok' : r.verdict === 'NEED_MORE' ? 'warn' : ''}`}>{verdict(r.verdict)}</span>
                  {r.lift != null && <span className="muted">{t('Lift', 'পরিবর্তন')} {(r.lift * 100).toFixed(1)}%</span>}
                  {r.pValue != null && <span className="muted">p = {r.pValue.toFixed(3)}</span>}
                  <span className="muted">{t(`At least ${r.minPerArm} people per arm before deciding.`, `সিদ্ধান্তের আগে প্রতি দলে অন্তত ${r.minPerArm} জন।`)}</span>
                </div>
              </div>
            );
          })()}
        </div>
      ))}
      {edit && (
        <Drawer title={t('New experiment', 'নতুন পরীক্ষা')} onClose={() => setEdit(null)}>
          <label className="f"><span>{t('Name', 'নাম')}</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder={t('Share cards on Home', 'হোমে শেয়ার কার্ড')} /></label>
          <label className="f"><span>{t('Feature key', 'ফিচার কী')}</span><select className="input" value={edit.featureKey} onChange={(e) => setEdit({ ...edit, featureKey: e.target.value })}>
            <option value="">—</option>
            {(data?.keys ?? []).map((k: any) => <option key={k.key} value={k.key}>{k.key} · {lx(k.name)}{k.state !== 'ON' ? ` (${k.state})` : ''}</option>)}
          </select></label>
          <label className="f"><span>{t('Goal', 'লক্ষ্য')}</span><select className="input" value={edit.goal} onChange={(e) => setEdit({ ...edit, goal: e.target.value })}>
            {Object.entries(GOAL).map(([k, v]) => <option key={k} value={k}>{t(v[0], v[1])}</option>)}
          </select></label>
          <label className="f"><span>{t('Share in arm B (gets the feature), %', 'B দলের ভাগ (ফিচার পায়), %')}</span><input className="input" type="number" min={1} max={99} value={edit.splitPercent} onChange={(e) => setEdit({ ...edit, splitPercent: e.target.value })} /></label>
          <label className="f"><span>{t('What do you expect?', 'কী আশা করছেন?')}</span><textarea className="input" rows={3} value={edit.hypothesis} onChange={(e) => setEdit({ ...edit, hypothesis: e.target.value })} /></label>
          <button className="btn" style={{ marginTop: 12 }} disabled={!edit.name || !edit.featureKey} onClick={save}>{t('Save as draft', 'খসড়া হিসেবে রাখুন')}</button>
        </Drawer>
      )}
    </>
  );
}

/** Interface languages (Phase 3 M36): translations keyed by the app's English text; missing ones stay English. */
export function LanguagesPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/locales');
  const [code, setCode] = useState<string | null>(null);
  const one = useLoad<any>(code ? `/admin/locales/${code}` : null, [code]);
  const [q, setQ] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<any | null>(null);
  const strings: Record<string, string> = one.data?.strings ?? {};
  const keys = useMemo(() => (one.data?.keys ?? []).filter((k: any) => (!onlyMissing || !strings[k.en]) && (!q || k.en.toLowerCase().includes(q.toLowerCase()) || k.screen.includes(q.toLowerCase()) || (strings[k.en] ?? '').includes(q))), [one.data, q, onlyMissing]);
  const saveAll = async () => {
    try { await api(`/admin/locales/${code}/strings`, 'PUT', { strings: draft }); setDraft({}); one.reload(); reload(); toast(t('Saved', 'সেভ হয়েছে')); } catch (e: any) { toast(e.message); }
  };
  const setStatus = async (status: string) => {
    let reviewer: string | null | undefined;
    if (status === 'PUBLISHED') { reviewer = prompt(t('Name of the reviewer who checked this translation', 'যিনি অনুবাদটি যাচাই করেছেন তাঁর নাম')); if (!reviewer) return; }
    try { await api(`/admin/locales/${code}/status`, 'POST', { status, reviewer }); one.reload(); reload(); } catch (e: any) { toast(e.message); }
  };
  const create = async () => { try { await api('/admin/locales', 'POST', adding); setAdding(null); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <>
      <Header title={t('Languages', 'ভাষা')} sub={t('Interface languages besides Bangla and English. Each text is keyed by its English wording; anything not translated stays English. Content (duas, articles) stays Bangla/English.', 'বাংলা ও ইংরেজি ছাড়া অন্য ইন্টারফেস ভাষা। প্রতিটি লেখা তার ইংরেজি রূপ দিয়ে চিহ্নিত; অনূদিত না হলে ইংরেজিতে থাকে। কনটেন্ট (দোয়া, লেখা) বাংলা/ইংরেজিতে থাকে।')}>
        <button className="btn" onClick={() => setAdding({ code: '', name: '', nativeName: '', rtl: false })}><Plus size={16} /> {t('Add language', 'ভাষা যোগ করুন')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {(data ?? []).map((l) => (
          <div key={l.code} className="card" style={{ minWidth: 220, cursor: 'pointer', outline: code === l.code ? '2px solid var(--primary)' : undefined }} onClick={() => { setCode(l.code); setDraft({}); }}>
            <b><Languages size={16} /> {l.nativeName}</b> <span className="muted">{l.name} · {l.code}{l.rtl ? ' · RTL' : ''}</span>
            <div style={{ marginTop: 6 }}><span className={`pill ${l.status === 'PUBLISHED' ? 'ok' : 'warn'}`}>{l.status === 'PUBLISHED' ? t('Reviewed', 'যাচাই হয়েছে') : l.status === 'REVIEW' ? t('Being reviewed', 'যাচাই চলছে') : t('Draft (hidden)', 'খসড়া (লুকানো)')}</span> <span className="muted">{l.done}/{l.total} · {l.percent}%</span></div>
          </div>
        ))}
      </div>
      {code && one.data && (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>{t('Texts with {} hold a number or a name. Write {1}, {2}, … where each one goes, in any order.', '{} থাকা লেখায় একটি সংখ্যা বা নাম বসে। অনুবাদে যেখানে যেটি যাবে সেখানে {1}, {2}, … লিখুন, যেকোনো ক্রমে।')}</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <input className="input" style={{ width: 260 }} placeholder={t('Search text or screen', 'লেখা বা স্ক্রিন খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> {t('Only missing', 'শুধু বাকিগুলো')}</label>
            <span style={{ flex: 1 }} />
            {one.data.reviewedBy && <span className="muted"><CheckCircle2 size={14} /> {one.data.reviewedBy}</span>}
            {one.data.status !== 'PUBLISHED' && <button className="btn soft sm" onClick={() => setStatus('PUBLISHED')}>{t('Mark reviewed', 'যাচাই হয়েছে চিহ্নিত করুন')}</button>}
            {one.data.status === 'DRAFT' && <button className="btn soft sm" onClick={() => setStatus('REVIEW')}>{t('Show in the app', 'অ্যাপে দেখান')}</button>}
            {one.data.status !== 'DRAFT' && <button className="btn soft sm" onClick={() => setStatus('DRAFT')}>{t('Hide from the app', 'অ্যাপ থেকে লুকান')}</button>}
            <button className="btn sm" disabled={!Object.keys(draft).length} onClick={saveAll}>{t(`Save ${Object.keys(draft).length} change(s)`, `${Object.keys(draft).length}টি পরিবর্তন সেভ করুন`)}</button>
          </div>
          <div className="tablewrap"><table>
            <thead><tr><th style={{ width: '38%' }}>English</th><th style={{ width: '14%' }}>{t('Screen', 'স্ক্রিন')}</th><th>{one.data.nativeName}</th></tr></thead>
            <tbody>
              {keys.slice(0, 300).map((k: any) => (
                <tr key={k.en}>
                  <td style={{ whiteSpace: 'pre-wrap' }}>{k.en}<div className="muted">{k.bn}</div></td>
                  <td className="muted">{k.screen}</td>
                  <td><textarea className="input" rows={k.en.length > 80 ? 3 : 1} dir={one.data.rtl ? 'rtl' : 'ltr'} value={draft[k.en] ?? strings[k.en] ?? ''} onChange={(e) => setDraft({ ...draft, [k.en]: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {keys.length > 300 && <p className="muted">{t(`Showing 300 of ${keys.length}. Search to narrow down.`, `${keys.length}টির মধ্যে ৩০০টি দেখানো হচ্ছে। খুঁজে ছোট করুন।`)}</p>}
        </div>
      )}
      {adding && (
        <Drawer title={t('Add language', 'ভাষা যোগ করুন')} onClose={() => setAdding(null)}>
          <label className="f"><span>{t('Code', 'কোড')}</span><input className="input" value={adding.code} onChange={(e) => setAdding({ ...adding, code: e.target.value })} placeholder="ar" /></label>
          <label className="f"><span>{t('Name in English', 'ইংরেজিতে নাম')}</span><input className="input" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Arabic" /></label>
          <label className="f"><span>{t('Name in the language', 'সেই ভাষায় নাম')}</span><input className="input" value={adding.nativeName} onChange={(e) => setAdding({ ...adding, nativeName: e.target.value })} placeholder="العربية" /></label>
          <label className="row" style={{ gap: 6, marginTop: 8 }}><input type="checkbox" checked={adding.rtl} onChange={(e) => setAdding({ ...adding, rtl: e.target.checked })} /> {t('Right to left', 'ডান থেকে বামে')}</label>
          <p className="muted">{t('New languages start hidden. Add a feature key for it in Feature control if you want to switch it per country.', 'নতুন ভাষা লুকানো অবস্থায় শুরু হয়। দেশভেদে চালু করতে ফিচার নিয়ন্ত্রণে একটি কী যোগ করুন।')}</p>
          <button className="btn" onClick={create}>{t('Create', 'তৈরি করুন')}</button>
        </Drawer>
      )}
    </>
  );
}
