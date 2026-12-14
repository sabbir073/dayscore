'use client';

import { CheckCircle2, KeyRound, PlugZap } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, LANG, t, useLoad, when } from '@/lib/ui';

const GROUPS: Record<string, [string, string]> = { PAYMENTS: ['Payments', 'পেমেন্ট'], STORES: ['App stores', 'অ্যাপ স্টোর'], ADS: ['Ads', 'বিজ্ঞাপন'], AI: ['AI', 'এআই'], HEALTH: ['Health data', 'স্বাস্থ্য ডেটা'], MESSAGING: ['Messaging', 'বার্তা'], AUTH: ['Sign-in', 'সাইন-ইন'] };

/** Admin-managed keys: every gateway, store, ad, AI and data provider (owner rule). */
export function IntegrationsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/integrations');
  const [edit, setEdit] = useState<any>(null);
  return (
    <>
      <Header title={t('Integrations and keys', 'ইন্টিগ্রেশন ও কী')} sub={t('Enter provider keys here. Secrets are encrypted on the server and never shown again in full. A feature starts working as soon as its keys are saved.', 'প্রোভাইডারের কী এখানে দিন। গোপন কী সার্ভারে এনক্রিপ্ট থাকে, পুরোটা আর দেখানো হয় না। কী সংরক্ষণ করলেই ফিচার কাজ শুরু করে।')} />
      {error && <div className="err">{error}</div>}
      {Object.entries(GROUPS).map(([g, label]) => {
        const items = (data ?? []).filter((d) => d.group === g);
        if (!items.length) return null;
        return (
          <div key={g} style={{ marginBottom: 18 }}>
            <h2>{t(label[0], label[1])}</h2>
            <div className="grid g2">{items.map((d) => (
              <div key={d.id} className="card click" onClick={() => setEdit(d)} style={{ cursor: 'pointer' }}>
                <div className="row spread"><b><PlugZap size={16} /> {LANG === 'bn' ? d.bn : d.en}</b>
                  <span className={`pill ${d.ready && d.enabled ? 'ok' : d.ready ? 'warn' : 'bad'}`}>{d.ready ? (d.enabled ? `${t('Ready', 'প্রস্তুত')} · ${d.mode === 'LIVE' ? t('live', 'লাইভ') : t('sandbox', 'স্যান্ডবক্স')}` : t('Disabled', 'নিষ্ক্রিয়')) : t('Keys needed', 'কী লাগবে')}</span></div>
                <div className="sub" style={{ marginTop: 6 }}>{d.help}</div>
                {d.features.length > 0 && <div className="sub" style={{ marginTop: 6, fontSize: 12 }}>{t('Turns on', 'চালু করে')}: {d.features.join(', ')}</div>}
                {d.lastTestAt && <div className="sub" style={{ fontSize: 12 }}>{t('Last test', 'শেষ পরীক্ষা')}: {when(d.lastTestAt)} · {d.lastTestOk ? '✓' : '✗'}</div>}
              </div>
            ))}</div>
          </div>
        );
      })}
      {edit && <Editor d={edit} toast={toast} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function Editor({ d, toast, onClose, onSaved }: { d: any; toast: (s: string) => void; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(d.values);
  const [mode, setMode] = useState(d.mode); const [enabled, setEnabled] = useState(d.enabled || !d.updatedAt);
  const save = async () => {
    try {
      const r = await api<any>(`/admin/integrations/${d.id}`, 'POST', { values, mode, enabled });
      toast(r.turnedOn?.length ? `${t('Saved. Turned on', 'সংরক্ষিত। চালু হলো')}: ${r.turnedOn.join(', ')}` : r.ready ? t('Saved', 'সংরক্ষিত') : t('Saved. Some required keys are still missing.', 'সংরক্ষিত। কিছু আবশ্যক কী এখনো বাকি।'));
      onSaved();
    } catch (e: any) { toast(e.message); }
  };
  const test = async () => { try { const r = await api<any>(`/admin/integrations/${d.id}/test`, 'POST', {}); toast(r.message); } catch (e: any) { toast(e.message); } };
  return (
    <Drawer title={LANG === 'bn' ? d.bn : d.en} onClose={onClose}>
      <div className="sub" style={{ marginBottom: 12 }}>{d.help}</div>
      <div className="grid g2">
        <label className="f"><span>{t('Mode', 'মোড')}</span><select className="input" value={mode} onChange={(e) => setMode(e.target.value)}><option value="SANDBOX">{t('Sandbox / test', 'স্যান্ডবক্স / টেস্ট')}</option><option value="LIVE">{t('Live', 'লাইভ')}</option></select></label>
        <label className="f"><span>{t('Enabled', 'সক্রিয়')}</span><select className="input" value={enabled ? '1' : '0'} onChange={(e) => setEnabled(e.target.value === '1')}><option value="1">{t('Yes', 'হ্যাঁ')}</option><option value="0">{t('No', 'না')}</option></select></label>
      </div>
      {d.fields.map((f: any) => (
        <label key={f.key} className="f"><span>{f.secret && <KeyRound size={12} />} {LANG === 'bn' ? f.bn : f.en}{d.required.includes(f.key) ? ' *' : ''}</span>
          {f.textarea
            ? <textarea className="input" rows={4} placeholder={f.secret && values[f.key] ? t('Stored. Paste a new value to replace.', 'সংরক্ষিত আছে। বদলাতে নতুন মান দিন।') : f.hint ?? ''} value={f.secret && values[f.key]?.startsWith('••••') ? '' : values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
            : <input className="input" type={f.secret ? 'password' : 'text'} autoComplete="off" placeholder={f.secret && values[f.key] ? values[f.key] : f.hint ?? ''} value={f.secret && values[f.key]?.startsWith('••••') ? '' : values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />}
        </label>
      ))}
      <div className="sub" style={{ fontSize: 12, marginBottom: 10 }}>{t('Leave a secret blank to keep the stored one. Type - to clear it.', 'গোপন কী খালি রাখলে আগেরটাই থাকবে। মুছতে - লিখুন।')}</div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ flex: 1 }} onClick={save}><CheckCircle2 size={16} /> {t('Save keys', 'কী সংরক্ষণ')}</button>
        <button className="btn soft" onClick={test}>{t('Test connection', 'সংযোগ পরীক্ষা')}</button>
      </div>
    </Drawer>
  );
}
