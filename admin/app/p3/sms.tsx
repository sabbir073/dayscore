'use client';

import { CheckCircle2, MessageSquareText, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, lx, t, useLoad } from '@/lib/ui';

const TYPES = ['EXPENSE', 'INCOME', 'TRANSFER'];

/**
 * SMS patterns for money import (Phase 3 M34). One row per message shape; named groups amount (required), fee, balance,
 * party, trxId. The test box parses a pasted SMS on the server and stores nothing.
 */
export function SmsPatternsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/sms-patterns');
  const [edit, setEdit] = useState<any | null>(null);
  const [text, setText] = useState('');
  const [res, setRes] = useState<any>(null);
  const test = async () => { try { setRes(await api('/admin/sms-patterns/test', 'POST', { text })); } catch (e: any) { toast(e.message); } };
  const senders = [...new Set((data ?? []).map((r) => r.sender))];
  return (
    <>
      <Header title={t('SMS patterns', 'SMS প্যাটার্ন')} sub={t('How the app reads a shared bKash, Nagad, Rocket or bank SMS. Users never grant SMS permission; the text is parsed and not saved.', 'শেয়ার করা বিকাশ, নগদ, রকেট বা ব্যাংকের SMS অ্যাপ কীভাবে পড়বে। ব্যবহারকারী SMS পারমিশন দেন না; লেখা পড়ে সেভ করা হয় না।')}>
        <button className="btn" onClick={() => setEdit({ sender: '', senderIds: '', label: { en: '', bn: '' }, txType: 'EXPENSE', regex: '', example: '', category: '', active: true })}><Plus size={16} /> {t('New pattern', 'নতুন প্যাটার্ন')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <b><MessageSquareText size={16} /> {t('Try an SMS', 'একটি SMS পরীক্ষা করুন')}</b>
        <textarea className="input" rows={3} style={{ marginTop: 8 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="You have sent Tk 500.00 to 01XXXXXXXXX successfully..." />
        <div className="row" style={{ marginTop: 8, gap: 8 }}>
          <button className="btn" onClick={test} disabled={!text.trim()}>{t('Read it', 'পড়ুন')}</button>
          {res && (res.ok
            ? <span className="pill ok">{res.result.sender} · {lx(res.result.label)} · ৳{res.result.amount}{res.result.fee ? ` (+${res.result.fee})` : ''}{res.result.balance != null ? ` · bal ${res.result.balance}` : ''}{res.result.trxId ? ` · ${res.result.trxId}` : ''}</span>
            : <span className="pill warn">{res.error ?? t('No pattern matched', 'কোনো প্যাটার্ন মেলেনি')}</span>)}
        </div>
      </div>
      {senders.map((s) => (
        <div className="card" key={s} style={{ marginBottom: 12 }}>
          <b>{s}</b>
          <div className="tablewrap" style={{ marginTop: 8 }}><table><tbody>
            {(data ?? []).filter((r) => r.sender === s).map((r) => (
              <tr key={r.id} onClick={() => setEdit({ ...r, senderIds: r.senderIds.join(', ') })} style={{ cursor: 'pointer', opacity: r.active ? 1 : 0.5 }}>
                <td>{lx(r.label)}</td><td><span className="pill">{r.txType}</span></td>
                <td style={{ textAlign: 'right' }}>{r.exampleOk ? <span className="pill ok"><CheckCircle2 size={12} /> {t('Example reads', 'উদাহরণ মেলে')}</span> : <span className="pill warn"><TriangleAlert size={12} /> {t('Example fails', 'উদাহরণ মেলে না')}</span>}</td>
              </tr>
            ))}
          </tbody></table></div>
        </div>
      ))}
      {edit && <PatternDrawer row={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} toast={toast} />}
    </>
  );
}

function PatternDrawer({ row, onClose, onSaved, toast }: { row: any; onClose: () => void; onSaved: () => void; toast: (s: string) => void }) {
  const [r, setR] = useState<any>(row);
  const [check, setCheck] = useState<any>(null);
  const set = (k: string, v: any) => setR((x: any) => ({ ...x, [k]: v }));
  const body = () => ({ sender: r.sender, senderIds: String(r.senderIds).split(',').map((x) => x.trim()).filter(Boolean), label: r.label, txType: r.txType, regex: r.regex, example: r.example, category: r.category, active: r.active, sortOrder: r.sortOrder });
  const save = async () => {
    try { await (r.id ? api(`/admin/sms-patterns/${r.id}`, 'PATCH', body()) : api('/admin/sms-patterns', 'POST', body())); toast(t('Saved', 'সেভ হয়েছে')); onSaved(); } catch (e: any) { toast(e.message); }
  };
  const del = async () => {
    if (!confirm(t('Delete this pattern?', 'এই প্যাটার্ন মুছবেন?'))) return;
    try { await api(`/admin/sms-patterns/${r.id}`, 'DELETE'); onSaved(); } catch (e: any) { toast(e.message); }
  };
  const tryIt = async () => { try { setCheck(await api('/admin/sms-patterns/test', 'POST', { text: r.example, regex: r.regex, txType: r.txType })); } catch (e: any) { toast(e.message); } };
  return (
    <Drawer title={r.id ? t('Edit pattern', 'প্যাটার্ন বদলান') : t('New pattern', 'নতুন প্যাটার্ন')} onClose={onClose}>
      <div className="grid g2">
        <label className="f"><span>{t('Sender name', 'প্রেরকের নাম')}</span><input className="input" value={r.sender} onChange={(e) => set('sender', e.target.value)} /></label>
        <label className="f"><span>{t('Sender ids (comma separated)', 'প্রেরক আইডি (কমা দিয়ে)')}</span><input className="input" value={r.senderIds} onChange={(e) => set('senderIds', e.target.value)} /></label>
        <label className="f"><span>{t('Label (English)', 'লেবেল (ইংরেজি)')}</span><input className="input" value={r.label?.en ?? ''} onChange={(e) => set('label', { ...r.label, en: e.target.value })} /></label>
        <label className="f"><span>{t('Label (Bangla)', 'লেবেল (বাংলা)')}</span><input className="input" value={r.label?.bn ?? ''} onChange={(e) => set('label', { ...r.label, bn: e.target.value })} /></label>
        <label className="f"><span>{t('Type', 'ধরন')}</span><select className="input" value={r.txType} onChange={(e) => set('txType', e.target.value)}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="f"><span>{t('Default category id', 'ডিফল্ট খাত আইডি')}</span><input className="input" value={r.category ?? ''} placeholder="cat_shopping" onChange={(e) => set('category', e.target.value)} /></label>
      </div>
      <label className="f"><span>{t('Pattern (JavaScript regex, case-insensitive; groups amount, fee, balance, party, trxId)', 'প্যাটার্ন (JavaScript regex; গ্রুপ amount, fee, balance, party, trxId)')}</span>
        <textarea className="input" rows={4} style={{ fontFamily: 'monospace', fontSize: 12 }} value={r.regex} onChange={(e) => set('regex', e.target.value)} /></label>
      <label className="f"><span>{t('Example SMS (must read with this pattern)', 'উদাহরণ SMS (এই প্যাটার্নে পড়া যেতে হবে)')}</span>
        <textarea className="input" rows={3} value={r.example} onChange={(e) => set('example', e.target.value)} /></label>
      <div className="row" style={{ gap: 8, margin: '8px 0' }}>
        <button className="btn ghost sm" onClick={tryIt}>{t('Test the example', 'উদাহরণ পরীক্ষা')}</button>
        {check && (check.ok ? <span className="pill ok">৳{check.result.amount} · fee {check.result.fee} · bal {String(check.result.balance)} · {check.result.party} · {check.result.trxId}</span> : <span className="pill warn">{check.error ?? t('Does not match', 'মেলে না')}</span>)}
      </div>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!r.active} onChange={(e) => set('active', e.target.checked)} /> {t('Active', 'চালু')}</label>
      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <button className="btn" onClick={save}>{t('Save', 'সেভ')}</button>
        {r.id && <button className="btn ghost" onClick={del}>{t('Delete', 'মুছুন')}</button>}
      </div>
    </Drawer>
  );
}
