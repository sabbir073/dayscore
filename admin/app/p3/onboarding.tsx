'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, lx, t, useLoad } from '@/lib/ui';

const TYPES = ['SINGLE', 'MULTI', 'DATE', 'TIMES', 'CONSENT', 'CHILDREN', 'BODY', 'EYES', 'CONDITIONS', 'MEDICINES', 'STORY'];
const CHAPTERS = ['about', 'family', 'work', 'health', 'food', 'sleep', 'story'];

/**
 * Master Prompt Part B.1/M46: every life question after the intro screens. Text, options and the show-if rule change
 * here and the app shows the change on next open, without a release. Special types (CHILDREN, BODY, EYES, CONDITIONS,
 * MEDICINES, DATE dob) also write into the person's profile, so their keys should stay as they are.
 */
export function OnboardingPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/onboarding/questions');
  const [edit, setEdit] = useState<any | null>(null);
  const rows = data ?? [];
  return (
    <>
      <Header title={t('Onboarding questions', 'অনবোর্ডিং প্রশ্ন')} sub={t('The life questions after the intro screens. Show-if uses answers by key plus age, sex, religion and profession, e.g. sex == \'FEMALE\' && age >= 15.', 'পরিচিতি স্ক্রিনের পরের জীবনের প্রশ্ন। Show-if-এ উত্তরের key আর age, sex, religion, profession ব্যবহার করা যায়, যেমন sex == \'FEMALE\' && age >= 15।')}>
        <button className="btn" onClick={() => setEdit({ key: '', chapter: 'family', order: (rows.at(-1)?.order ?? 0) + 1, type: 'SINGLE', text: { en: '', bn: '' }, line: null, help: null, options: [], showIf: '', required: false, active: true, isNew: true })}><Plus size={16} /> {t('New question', 'নতুন প্রশ্ন')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      {CHAPTERS.map((c) => rows.some((r) => r.chapter === c) && (
        <div className="card" key={c} style={{ marginBottom: 12 }}>
          <b style={{ textTransform: 'capitalize' }}>{c}</b>
          <div className="tablewrap" style={{ marginTop: 8 }}><table><tbody>
            {rows.filter((r) => r.chapter === c).map((r) => (
              <tr key={r.key} onClick={() => setEdit({ ...r, showIf: r.showIf ?? '' })} style={{ cursor: 'pointer', opacity: r.active ? 1 : 0.45 }}>
                <td style={{ width: 40 }}>{r.order}</td>
                <td>{lx(r.text)}<div className="muted" style={{ fontSize: 12 }}>{r.key}</div></td>
                <td><span className="pill">{r.type}</span>{r.required && <span className="pill warn" style={{ marginLeft: 4 }}>{t('required', 'আবশ্যক')}</span>}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{r.showIf ?? ''}</td>
              </tr>
            ))}
          </tbody></table></div>
        </div>
      ))}
      {edit && <QuestionDrawer row={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} toast={toast} />}
    </>
  );
}

function QuestionDrawer({ row, onClose, onSaved, toast }: { row: any; onClose: () => void; onSaved: () => void; toast: (s: string) => void }) {
  const [r, setR] = useState<any>(row);
  const [opts, setOpts] = useState<string>(JSON.stringify(row.options ?? [], null, 1));
  const set = (k: string, v: any) => setR((x: any) => ({ ...x, [k]: v }));
  const L = (k: 'text' | 'line' | 'help', lang: 'en' | 'bn', v: string) => set(k, { ...(r[k] ?? { en: '', bn: '' }), [lang]: v });
  const save = async () => {
    let options: any;
    try { options = JSON.parse(opts || '[]'); } catch { return toast(t('Options must be JSON', 'অপশন JSON হতে হবে')); }
    const clean = (x: any) => (x && (x.en || x.bn) ? x : null);
    try {
      await api(`/admin/onboarding/questions/${encodeURIComponent(r.key)}`, 'PUT', {
        chapter: r.chapter, order: Number(r.order), type: r.type, text: r.text, line: clean(r.line), help: clean(r.help), options, showIf: r.showIf?.trim() || null, required: !!r.required, active: !!r.active,
      });
      toast(t('Saved. The app shows it on next open.', 'সেভ হয়েছে। অ্যাপ পরের বার খুললেই দেখাবে।'));
      onSaved();
    } catch (e: any) { toast(e.message); }
  };
  const hide = async () => {
    if (!confirm(t('Hide this question in the app?', 'অ্যাপে এই প্রশ্ন লুকাবেন?'))) return;
    try { await api(`/admin/onboarding/questions/${encodeURIComponent(r.key)}`, 'DELETE'); onSaved(); } catch (e: any) { toast(e.message); }
  };
  return (
    <Drawer title={r.isNew ? t('New question', 'নতুন প্রশ্ন') : r.key} onClose={onClose}>
      <div className="grid g2">
        <label className="f"><span>{t('Key (letters, numbers, _)', 'Key (অক্ষর, সংখ্যা, _)')}</span><input className="input" value={r.key} disabled={!r.isNew} onChange={(e) => set('key', e.target.value)} /></label>
        <label className="f"><span>{t('Type', 'ধরন')}</span><select className="input" value={r.type} onChange={(e) => set('type', e.target.value)}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="f"><span>{t('Chapter', 'অধ্যায়')}</span><select className="input" value={r.chapter} onChange={(e) => set('chapter', e.target.value)}>{CHAPTERS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="f"><span>{t('Order', 'ক্রম')}</span><input className="input" type="number" value={r.order} onChange={(e) => set('order', e.target.value)} /></label>
        <label className="f"><span>{t('Question (English)', 'প্রশ্ন (ইংরেজি)')}</span><input className="input" value={r.text?.en ?? ''} onChange={(e) => L('text', 'en', e.target.value)} /></label>
        <label className="f"><span>{t('Question (Bangla)', 'প্রশ্ন (বাংলা)')}</span><input className="input" value={r.text?.bn ?? ''} onChange={(e) => L('text', 'bn', e.target.value)} /></label>
        <label className="f"><span>{t('Companion line (English)', 'সঙ্গীর কথা (ইংরেজি)')}</span><input className="input" value={r.line?.en ?? ''} onChange={(e) => L('line', 'en', e.target.value)} /></label>
        <label className="f"><span>{t('Companion line (Bangla)', 'সঙ্গীর কথা (বাংলা)')}</span><input className="input" value={r.line?.bn ?? ''} onChange={(e) => L('line', 'bn', e.target.value)} /></label>
        <label className="f"><span>{t('Help (English)', 'সহায়তা (ইংরেজি)')}</span><input className="input" value={r.help?.en ?? ''} onChange={(e) => L('help', 'en', e.target.value)} /></label>
        <label className="f"><span>{t('Help (Bangla)', 'সহায়তা (বাংলা)')}</span><input className="input" value={r.help?.bn ?? ''} onChange={(e) => L('help', 'bn', e.target.value)} /></label>
      </div>
      <label className="f"><span>{t('Show if (empty = always)', 'দেখাবে যদি (খালি = সবসময়)')}</span>
        <input className="input" style={{ fontFamily: 'monospace' }} value={r.showIf} placeholder="maritalStatus != 'SINGLE' && age >= 18" onChange={(e) => set('showIf', e.target.value)} /></label>
      <label className="f"><span>{t('Options (JSON list of {"v", "en", "bn", "icon"}; for TIMES, v is the time key)', 'অপশন (JSON তালিকা {"v", "en", "bn", "icon"}; TIMES-এ v হলো সময়ের key)')}</span>
        <textarea className="input" rows={8} style={{ fontFamily: 'monospace', fontSize: 12 }} value={opts} onChange={(e) => setOpts(e.target.value)} /></label>
      <div className="row" style={{ gap: 16 }}>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!r.required} onChange={(e) => set('required', e.target.checked)} /> {t('Required (no "Tell later")', 'আবশ্যক ("পরে বলব" নেই)')}</label>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!r.active} onChange={(e) => set('active', e.target.checked)} /> {t('Active', 'চালু')}</label>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <button className="btn" onClick={save} disabled={!r.key || !r.text?.en}>{t('Save', 'সেভ')}</button>
        {!r.isNew && r.active && <button className="btn ghost" onClick={hide}>{t('Hide', 'লুকান')}</button>}
      </div>
    </Drawer>
  );
}
