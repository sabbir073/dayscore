'use client';

import { AlertTriangle, Building2, CreditCard, Download, Gift, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { api, getSession } from '@/lib/api';
import { Drawer, Header, StatusPill, lx, t, useLoad, when } from '@/lib/ui';

// Payments (Phase 3 M33): plans and prices, promo codes, payments, the failed-payment queue, refunds and admin grants.
// Gateway and store keys live on the Integrations page; until they are saved those methods stay hidden in the app.

const tk = (n: number, cur = 'BDT') => (cur === 'BDT' ? `৳${(n ?? 0).toLocaleString('en-US')}` : `${n} ${cur}`);
const PROV: Record<string, string> = { BKASH: 'bKash', NAGAD: 'Nagad', SSLCOMMERZ: 'SSLCommerz', GOOGLE_PLAY: 'Google Play', APP_STORE: 'App Store', MANUAL: 'Manual', TRIAL: 'Trial', PROMO: 'Promo' };

async function download(path: string, name: string) {
  const s = getSession();
  const r = await fetch(`/v1${path}`, { headers: { authorization: `Bearer ${s?.accessToken}` } });
  if (!r.ok) throw new Error(`Download failed (${r.status})`);
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

type Tab = 'overview' | 'payments' | 'failed' | 'refunds' | 'subs' | 'plans' | 'promos';

export function BillingPage({ toast }: { toast: (s: string) => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const tabs: [Tab, string][] = [['overview', t('Overview', 'সারসংক্ষেপ')], ['payments', t('Payments', 'পেমেন্ট')], ['failed', t('Failed queue', 'ব্যর্থ পেমেন্ট')], ['refunds', t('Refunds log', 'ফেরতের লগ')], ['subs', t('Subscriptions', 'সাবস্ক্রিপশন')], ['plans', t('Plans and prices', 'প্ল্যান ও দাম')], ['promos', t('Promo codes', 'প্রোমো কোড')]];
  return (
    <>
      <Header title={t('Payments', 'পেমেন্ট')} sub={t('Google Play, App Store, bKash, Nagad and SSLCommerz. Keys go in Integrations and keys; each method appears in the app as soon as its keys are saved.', 'গুগল প্লে, অ্যাপ স্টোর, বিকাশ, নগদ ও SSLCommerz। কী দিন "ইন্টিগ্রেশন ও কী" পাতায়; কী সংরক্ষণ করলেই অ্যাপে পদ্ধতিটি দেখা যাবে।')} />
      <div className="chips">{tabs.map(([k, l]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'overview' && <Overview />}
      {tab === 'payments' && <Payments toast={toast} />}
      {tab === 'failed' && <Payments toast={toast} failed />}
      {tab === 'refunds' && <Refunds />}
      {tab === 'subs' && <Subs toast={toast} />}
      {tab === 'plans' && <Plans toast={toast} />}
      {tab === 'promos' && <Promos toast={toast} />}
    </>
  );
}

function Overview() {
  const { data, error } = useLoad<any>('/admin/billing');
  if (error) return <div className="err">{error}</div>;
  if (!data) return null;
  return (
    <>
      <div className="grid g4">
        <div className="card stat"><b>{tk(data.revenue30)}</b><span className="sub">{t('Net revenue, 30 days (live only)', 'নিট আয়, ৩০ দিন (শুধু লাইভ)')}</span></div>
        <div className="card stat"><b>{data.paid30}</b><span className="sub">{t('Paid payments, 30 days', 'সফল পেমেন্ট, ৩০ দিন')}</span></div>
        <div className="card stat"><b>{data.failedQueue}</b><span className="sub">{t('Failed, not reviewed', 'ব্যর্থ, দেখা হয়নি')}</span></div>
        <div className="card stat"><b>{data.orgs}</b><span className="sub">{t('Active institutions', 'সক্রিয় প্রতিষ্ঠান')}</span></div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <b>{t('Active plans by source', 'উৎস অনুযায়ী চালু প্ল্যান')}</b>
        <div className="tablewrap" style={{ marginTop: 8 }}><table><tbody>
          {data.active.map((a: any) => <tr key={a.provider}><td>{PROV[a.provider] ?? a.provider}</td><td style={{ textAlign: 'right' }}>{a._count}</td></tr>)}
          {!data.active.length && <tr><td className="sub">{t('No active plans yet', 'এখনো কোনো চালু প্ল্যান নেই')}</td></tr>}
        </tbody></table></div>
      </div>
    </>
  );
}

function Payments({ toast, failed }: { toast: (s: string) => void; failed?: boolean }) {
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [open, setOpen] = useState<string | null>(null);
  const path = failed ? '/admin/billing/failed' : `/admin/billing/payments?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) })}`;
  const { data, error, reload } = useLoad<any[]>(path);
  return (
    <>
      {failed ? <div className="note warn" style={{ marginBottom: 12 }}><b><AlertTriangle size={14} /> {t('Payments that failed or are stuck', 'ব্যর্থ বা আটকে থাকা পেমেন্ট')}</b>{t('Check again with the gateway (money may have arrived late), refund, or mark as reviewed.', 'গেটওয়েতে আবার যাচাই করুন (টাকা দেরিতে আসতে পারে), ফেরত দিন, অথবা দেখা হয়েছে চিহ্ন দিন।')}</div>
        : <div className="row" style={{ marginBottom: 12 }}>
          <input className="input" style={{ maxWidth: 320 }} placeholder={t('Email, payment id or transaction id', 'ইমেইল, পেমেন্ট আইডি বা ট্রানজেকশন আইডি')} value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input" style={{ maxWidth: 200 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('Any status', 'যেকোনো অবস্থা')}</option>{['PAID', 'PENDING', 'FAILED', 'CANCELED', 'REFUNDED', 'PARTLY_REFUNDED'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>}
      {error && <div className="err">{error}</div>}
      <div className="card tablewrap"><table>
        <thead><tr><th>{t('When', 'কখন')}</th><th>{t('Person', 'ব্যক্তি')}</th><th>{t('Plan', 'প্ল্যান')}</th><th>{t('Method', 'পদ্ধতি')}</th><th>{t('Amount', 'পরিমাণ')}</th><th>{t('Status', 'অবস্থা')}</th></tr></thead>
        <tbody>{(data ?? []).map((p) => (
          <tr key={p.id} className="click" onClick={() => setOpen(p.id)}>
            <td>{when(p.createdAt)}</td><td>{p.user?.name}<div className="sub" style={{ fontSize: 12 }}>{p.user?.email}</div></td><td>{p.planCode}</td>
            <td>{PROV[p.provider] ?? p.provider}{p.sandbox && <> <span className="pill warn">{t('test', 'টেস্ট')}</span></>}</td><td>{tk(p.amount, p.currency)}{p.discount ? <div className="sub" style={{ fontSize: 12 }}>−{tk(p.discount)} {p.promoCode}</div> : null}</td><td><StatusPill v={p.status} />{p.failReason && <div className="sub" style={{ fontSize: 12 }}>{p.failReason}</div>}</td>
          </tr>))}
          {data && !data.length && <tr><td colSpan={6} className="sub">{t('Nothing here', 'এখানে কিছু নেই')}</td></tr>}
        </tbody></table></div>
      {open && <PaymentDrawer id={open} onClose={() => { setOpen(null); reload(); }} toast={toast} />}
    </>
  );
}

function PaymentDrawer({ id, onClose, toast }: { id: string; onClose: () => void; toast: (s: string) => void }) {
  const { data, reload } = useLoad<any>(`/admin/billing/payments/${id}`);
  const [amt, setAmt] = useState(''); const [reason, setReason] = useState(''); const [manual, setManual] = useState(false);
  if (!data) return null;
  const left = data.amount - data.refunded;
  const act = async (fn: () => Promise<any>, ok: string) => { try { const r = await fn(); toast(r?.result ? `${ok}: ${r.result}${r.reason ? ` (${r.reason})` : ''}` : ok); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <Drawer title={`${tk(data.amount, data.currency)} · ${PROV[data.provider] ?? data.provider}`} onClose={onClose}>
      <div className="kv">
        <span>{t('Status', 'অবস্থা')}</span><div><StatusPill v={data.status} /></div>
        <span>{t('Person', 'ব্যক্তি')}</span><div>{data.user?.name} · {data.user?.email}</div>
        <span>{t('Plan', 'প্ল্যান')}</span><div>{data.planCode}{data.invoiceId ? ` · ${t('invoice', 'ইনভয়েস')}` : ''}</div>
        <span>{t('Payment id', 'পেমেন্ট আইডি')}</span><div style={{ fontFamily: 'monospace', fontSize: 12 }}>{data.id}</div>
        <span>{t('Gateway ref', 'গেটওয়ে রেফ')}</span><div style={{ fontFamily: 'monospace', fontSize: 12 }}>{data.externalId ?? '—'}</div>
        <span>{t('Transaction', 'ট্রানজেকশন')}</span><div style={{ fontFamily: 'monospace', fontSize: 12 }}>{data.trxId ?? '—'}</div>
        <span>{t('Refunded', 'ফেরত')}</span><div>{tk(data.refunded)}</div>
        <span>{t('Created / paid', 'তৈরি / পরিশোধ')}</span><div>{when(data.createdAt)} / {when(data.paidAt)}</div>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        {['PENDING', 'FAILED', 'CANCELED'].includes(data.status) && <button className="btn soft sm" onClick={() => act(() => api(`/admin/billing/payments/${id}/recheck`, 'POST'), t('Checked', 'যাচাই হলো'))}><RefreshCw size={14} /> {t('Check with gateway', 'গেটওয়েতে যাচাই')}</button>}
        {data.status === 'FAILED' && !data.reviewedAt && <button className="btn ghost sm" onClick={() => act(() => api(`/admin/billing/payments/${id}/reviewed`, 'POST'), t('Marked reviewed', 'দেখা হয়েছে'))}>{t('Mark reviewed', 'দেখা হয়েছে')}</button>}
      </div>
      {['PAID', 'PARTLY_REFUNDED'].includes(data.status) && left > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <b><RotateCcw size={14} /> {t('Refund', 'ফেরত')}</b>
          <div className="sub" style={{ margin: '4px 0 10px' }}>{data.provider === 'NAGAD' || data.provider === 'APP_STORE' || data.provider === 'MANUAL' || data.provider === 'PROMO' ? t('This method has no refund API: refund it there, then log it here.', 'এই পদ্ধতিতে ফেরতের API নেই: সেখানে ফেরত দিয়ে এখানে লগ করুন।') : t('Sends the refund to the provider. A full refund ends the plan it paid for.', 'প্রোভাইডারকে ফেরতের অনুরোধ পাঠায়। পুরো ফেরত দিলে প্ল্যানটি বন্ধ হয়।')}</div>
          <div className="grid g2"><label className="f"><span>{t(`Amount (max ${left})`, `পরিমাণ (সর্বোচ্চ ${left})`)}</span><input className="input" value={amt} placeholder={String(left)} onChange={(e) => setAmt(e.target.value)} /></label>
            <label className="f"><span>{t('Only log it (already refunded outside)', 'শুধু লগ (বাইরে ফেরত দেওয়া হয়েছে)')}</span><select className="input" value={manual ? '1' : '0'} onChange={(e) => setManual(e.target.value === '1')}><option value="0">{t('No', 'না')}</option><option value="1">{t('Yes', 'হ্যাঁ')}</option></select></label></div>
          <label className="f"><span>{t('Reason', 'কারণ')}</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <button className="btn danger" onClick={() => { if (confirm(t('Refund this payment?', 'এই পেমেন্ট ফেরত দেবেন?'))) act(() => api(`/admin/billing/payments/${id}/refund`, 'POST', { amount: Number(amt || left), reason, manual }), t('Refund saved', 'ফেরত সংরক্ষিত')); }}>{t('Refund', 'ফেরত দিন')}</button>
        </div>
      )}
      <h3 style={{ marginTop: 20 }}>{t('Events', 'ঘটনা')}</h3>
      <div className="tablewrap"><table><tbody>{data.events.map((e: any) => <tr key={e.id}><td>{when(e.createdAt)}</td><td>{e.kind}</td><td className="sub" style={{ fontSize: 12 }}>{JSON.stringify(e.data).slice(0, 120)}</td></tr>)}</tbody></table></div>
      {!!data.refunds.length && <><h3 style={{ marginTop: 20 }}>{t('Refunds', 'ফেরত')}</h3><div className="tablewrap"><table><tbody>{data.refunds.map((r: any) => <tr key={r.id}><td>{when(r.createdAt)}</td><td>{tk(r.amount)}</td><td><StatusPill v={r.status} /></td><td className="sub">{r.reason} {r.note}</td></tr>)}</tbody></table></div></>}
    </Drawer>
  );
}

function Refunds() {
  const { data, error } = useLoad<any[]>('/admin/billing/refunds');
  return (<>{error && <div className="err">{error}</div>}<div className="card tablewrap"><table>
    <thead><tr><th>{t('When', 'কখন')}</th><th>{t('Payment', 'পেমেন্ট')}</th><th>{t('Amount', 'পরিমাণ')}</th><th>{t('Result', 'ফলাফল')}</th><th>{t('By', 'কে')}</th><th>{t('Reason', 'কারণ')}</th></tr></thead>
    <tbody>{(data ?? []).map((r) => <tr key={r.id}><td>{when(r.createdAt)}</td><td>{PROV[r.payment?.provider] ?? ''} {tk(r.payment?.amount ?? 0)}<div className="sub" style={{ fontSize: 12 }}>{r.paymentId}</div></td><td>{tk(r.amount)}</td><td><StatusPill v={r.status} /><div className="sub" style={{ fontSize: 12 }}>{r.providerRef ?? r.note}</div></td><td>{r.by}</td><td>{r.reason}</td></tr>)}
      {data && !data.length && <tr><td colSpan={6} className="sub">{t('No refunds yet', 'এখনো কোনো ফেরত নেই')}</td></tr>}</tbody></table></div></>);
}

function Subs({ toast }: { toast: (s: string) => void }) {
  const [q, setQ] = useState('');
  const { data, error, reload } = useLoad<any[]>(`/admin/billing/subscriptions${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const [g, setG] = useState({ email: '', plan: 'PREMIUM_MONTHLY', days: '30', note: '' });
  const grant = async () => { try { await api('/admin/billing/grant', 'POST', { ...g, days: g.days ? Number(g.days) : null }); toast(t('Plan given', 'প্ল্যান দেওয়া হলো')); reload(); } catch (e: any) { toast(e.message); } };
  const revoke = async (id: string) => { if (!confirm(t('Stop this plan now?', 'এই প্ল্যান এখনই বন্ধ করবেন?'))) return; try { await api(`/admin/billing/subscriptions/${id}/revoke`, 'POST', {}); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <b><Gift size={16} /> {t('Give a plan (manual)', 'প্ল্যান দিন (ম্যানুয়াল)')}</b>
        <div className="sub" style={{ margin: '4px 0 10px' }}>{t('For support cases, staff and partners. Leave days empty for no end.', 'সাপোর্ট, কর্মী ও পার্টনারের জন্য। শেষ না চাইলে দিন খালি রাখুন।')}</div>
        <div className="row">
          <input className="input" style={{ maxWidth: 260 }} placeholder="email@…" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} />
          <select className="input" style={{ maxWidth: 200 }} value={g.plan} onChange={(e) => setG({ ...g, plan: e.target.value })}>{['PREMIUM_MONTHLY', 'PREMIUM_YEARLY', 'FAMILY_MONTHLY'].map((p) => <option key={p}>{p}</option>)}</select>
          <input className="input" style={{ maxWidth: 110 }} placeholder={t('days', 'দিন')} value={g.days} onChange={(e) => setG({ ...g, days: e.target.value })} />
          <input className="input" style={{ maxWidth: 220 }} placeholder={t('note', 'নোট')} value={g.note} onChange={(e) => setG({ ...g, note: e.target.value })} />
          <button className="btn" onClick={grant}><Plus size={14} /> {t('Give', 'দিন')}</button>
        </div>
      </div>
      <input className="input" style={{ maxWidth: 320, marginBottom: 12 }} placeholder={t('Search by email', 'ইমেইল দিয়ে খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <div className="err">{error}</div>}
      <div className="card tablewrap"><table>
        <thead><tr><th>{t('Person', 'ব্যক্তি')}</th><th>{t('Plan', 'প্ল্যান')}</th><th>{t('Source', 'উৎস')}</th><th>{t('Status', 'অবস্থা')}</th><th>{t('Ends', 'শেষ')}</th><th /></tr></thead>
        <tbody>{(data ?? []).map((s) => <tr key={s.id}><td>{s.user?.name ?? (s.familyId ? t('Family', 'পরিবার') : s.orgId ? t('Institution', 'প্রতিষ্ঠান') : '—')}<div className="sub" style={{ fontSize: 12 }}>{s.user?.email}</div></td><td>{s.planCode}</td><td>{PROV[s.provider] ?? s.provider}{s.autoRenew ? ` · ${t('renews', 'নবায়ন')}` : ''}</td><td><StatusPill v={s.status} /></td><td>{s.endsAt ? when(s.endsAt) : t('no end', 'শেষ নেই')}</td>
          <td>{!['GOOGLE_PLAY', 'APP_STORE', 'REVOKED', 'EXPIRED'].includes(s.provider) && !['REVOKED', 'EXPIRED'].includes(s.status) && <button className="btn ghost sm" onClick={() => revoke(s.id)}>{t('Stop', 'বন্ধ')}</button>}</td></tr>)}</tbody></table></div>
    </>
  );
}

function Plans({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/billing/plans');
  const [edit, setEdit] = useState<any | null>(null);
  const save = async () => {
    try {
      const prices = JSON.parse(edit.pricesText || '{}'); const storeIds = JSON.parse(edit.storeText || '{}');
      await api(`/admin/billing/plans/${edit.code}`, 'PUT', { title: edit.title, priceBdt: Number(edit.priceBdt), period: edit.period, kind: edit.kind, trialDays: Number(edit.trialDays), prices, storeIds, active: edit.active, sortOrder: Number(edit.sortOrder ?? 0) });
      toast(t('Plan saved', 'প্ল্যান সংরক্ষিত')); setEdit(null); reload();
    } catch (e: any) { toast(e.message); }
  };
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}><button className="btn soft" onClick={() => setEdit({ code: '', title: { en: '', bn: '' }, priceBdt: 0, period: 'MONTH', kind: 'PERSONAL', trialDays: 0, pricesText: '{}', storeText: '{}', active: true, isNew: true })}><Plus size={14} /> {t('New plan', 'নতুন প্ল্যান')}</button></div>
      {error && <div className="err">{error}</div>}
      <div className="card tablewrap"><table>
        <thead><tr><th>{t('Plan', 'প্ল্যান')}</th><th>{t('Kind', 'ধরন')}</th><th>{t('Price (BD)', 'দাম (BD)')}</th><th>{t('Other countries', 'অন্য দেশ')}</th><th>{t('Trial', 'ট্রায়াল')}</th><th>{t('Store ids', 'স্টোর আইডি')}</th><th>{t('On', 'চালু')}</th></tr></thead>
        <tbody>{(data ?? []).filter((p) => p.code !== 'FREE').map((p) => <tr key={p.code} className="click" onClick={() => setEdit({ ...p, pricesText: JSON.stringify(p.prices ?? {}, null, 1), storeText: JSON.stringify(p.storeIds ?? {}, null, 1) })}>
          <td>{lx(p.title)}<div className="sub" style={{ fontSize: 12 }}>{p.code}</div></td><td>{p.kind}</td><td>{tk(p.priceBdt)} / {p.period.toLowerCase()}</td><td className="sub">{Object.entries(p.prices ?? {}).map(([c, v]: any) => `${c} ${v.amount} ${v.currency ?? ''}`).join(', ') || '—'}</td><td>{p.trialDays ? `${p.trialDays} ${t('days', 'দিন')}` : '—'}</td><td className="sub" style={{ fontSize: 12 }}>{Object.values(p.storeIds ?? {}).join(', ') || '—'}</td><td><StatusPill v={p.active} /></td></tr>)}</tbody></table></div>
      {edit && <Drawer title={edit.isNew ? t('New plan', 'নতুন প্ল্যান') : edit.code} onClose={() => setEdit(null)}>
        {edit.isNew && <label className="f"><span>{t('Code (e.g. PREMIUM_WEEKLY)', 'কোড')}</span><input className="input" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /></label>}
        <div className="grid g2"><label className="f"><span>{t('Name (English)', 'নাম (ইংরেজি)')}</span><input className="input" value={edit.title?.en ?? ''} onChange={(e) => setEdit({ ...edit, title: { ...edit.title, en: e.target.value } })} /></label>
          <label className="f"><span>{t('Name (Bangla)', 'নাম (বাংলা)')}</span><input className="input" value={edit.title?.bn ?? ''} onChange={(e) => setEdit({ ...edit, title: { ...edit.title, bn: e.target.value } })} /></label></div>
        <div className="grid g2"><label className="f"><span>{t('Price in Bangladesh (taka)', 'বাংলাদেশে দাম (টাকা)')}</span><input className="input" value={edit.priceBdt} onChange={(e) => setEdit({ ...edit, priceBdt: e.target.value })} /></label>
          <label className="f"><span>{t('Period', 'মেয়াদ')}</span><select className="input" value={edit.period} onChange={(e) => setEdit({ ...edit, period: e.target.value })}>{['MONTH', 'YEAR', 'WEEK'].map((p) => <option key={p}>{p}</option>)}</select></label></div>
        <div className="grid g2"><label className="f"><span>{t('Kind', 'ধরন')}</span><select className="input" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{['PERSONAL', 'FAMILY', 'SEAT'].map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="f"><span>{t('Free trial days (web; store trials are set in the store)', 'ফ্রি ট্রায়ালের দিন')}</span><input className="input" value={edit.trialDays} onChange={(e) => setEdit({ ...edit, trialDays: e.target.value })} /></label></div>
        <label className="f"><span>{t('Prices in other countries, e.g. {"IN": {"amount": 249, "currency": "INR"}}', 'অন্য দেশের দাম')}</span><textarea className="input" value={edit.pricesText} onChange={(e) => setEdit({ ...edit, pricesText: e.target.value })} /></label>
        <label className="f"><span>{t('Store product ids, e.g. {"googlePlay": "premium_monthly", "appStore": "…"}', 'স্টোর প্রোডাক্ট আইডি')}</span><textarea className="input" value={edit.storeText} onChange={(e) => setEdit({ ...edit, storeText: e.target.value })} /></label>
        <label className="f"><span>{t('Shown in the app', 'অ্যাপে দেখাবে')}</span><select className="input" value={edit.active ? '1' : '0'} onChange={(e) => setEdit({ ...edit, active: e.target.value === '1' })}><option value="1">{t('Yes', 'হ্যাঁ')}</option><option value="0">{t('No', 'না')}</option></select></label>
        <button className="btn" onClick={save}>{t('Save plan', 'প্ল্যান সংরক্ষণ')}</button>
      </Drawer>}
    </>
  );
}

function Promos({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/billing/promos');
  const [f, setF] = useState({ code: '', kind: 'PERCENT', value: '20', maxUses: '', perUser: '1', endsAt: '', plans: '', note: '' });
  const save = async () => {
    try { await api('/admin/billing/promos', 'POST', { ...f, value: Number(f.value), maxUses: f.maxUses ? Number(f.maxUses) : null, perUser: Number(f.perUser || 1), endsAt: f.endsAt || null, plans: f.plans ? f.plans.split(',').map((s) => s.trim()).filter(Boolean) : [] }); toast(t('Code saved', 'কোড সংরক্ষিত')); reload(); } catch (e: any) { toast(e.message); }
  };
  const flip = async (code: string, active: boolean) => { try { await api(`/admin/billing/promos/${code}`, 'PATCH', { active }); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <b>{t('New or edit a code', 'নতুন বা বদলান')}</b>
        <div className="sub" style={{ margin: '4px 0 10px' }}>{t('PERCENT and AMOUNT lower the price at checkout. FREE_DAYS adds days (alone, or after a payment).', 'PERCENT ও AMOUNT চেকআউটে দাম কমায়। FREE_DAYS দিন যোগ করে।')}</div>
        <div className="row">
          <input className="input" style={{ maxWidth: 150 }} placeholder="EID50" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
          <select className="input" style={{ maxWidth: 140 }} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{['PERCENT', 'AMOUNT', 'FREE_DAYS'].map((k) => <option key={k}>{k}</option>)}</select>
          <input className="input" style={{ maxWidth: 90 }} placeholder={t('value', 'মান')} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
          <input className="input" style={{ maxWidth: 110 }} placeholder={t('max uses', 'সর্বোচ্চ')} value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />
          <input className="input" style={{ maxWidth: 160 }} type="date" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} />
          <input className="input" style={{ maxWidth: 220 }} placeholder={t('plans (empty = all)', 'প্ল্যান (খালি = সব)')} value={f.plans} onChange={(e) => setF({ ...f, plans: e.target.value })} />
          <button className="btn" onClick={save}>{t('Save', 'সংরক্ষণ')}</button>
        </div>
      </div>
      {error && <div className="err">{error}</div>}
      <div className="card tablewrap"><table>
        <thead><tr><th>{t('Code', 'কোড')}</th><th>{t('Gives', 'দেয়')}</th><th>{t('Used', 'ব্যবহার')}</th><th>{t('Ends', 'শেষ')}</th><th>{t('Plans', 'প্ল্যান')}</th><th>{t('On', 'চালু')}</th></tr></thead>
        <tbody>{(data ?? []).map((p) => <tr key={p.code}><td><b>{p.code}</b><div className="sub" style={{ fontSize: 12 }}>{p.note}</div></td><td>{p.kind === 'PERCENT' ? `${p.value}%` : p.kind === 'AMOUNT' ? tk(p.value) : `${p.value} ${t('days', 'দিন')}`}</td><td>{p.used}{p.maxUses ? ` / ${p.maxUses}` : ''}</td><td>{p.endsAt ? when(p.endsAt) : '—'}</td><td className="sub">{p.plans.join(', ') || t('all', 'সব')}</td>
          <td><button className={`toggle ${p.active ? 'on' : ''}`} onClick={() => flip(p.code, !p.active)} aria-label="on/off" /></td></tr>)}</tbody></table></div>
    </>
  );
}

// ---- Institutions ---------------------------------------------------------------------------------------------------

export function OrgsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any[]>('/admin/billing/orgs');
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState<any | null>(null);
  const create = async () => {
    try { await api('/admin/billing/orgs', 'POST', { ...f, seats: Number(f.seats), seatPriceBdt: Number(f.seatPriceBdt), vatPct: Number(f.vatPct), months: f.months ? Number(f.months) : undefined, trialDays: f.trialDays ? Number(f.trialDays) : undefined }); toast(t('Institution created', 'প্রতিষ্ঠান তৈরি হলো')); setF(null); reload(); } catch (e: any) { toast(e.message); }
  };
  return (
    <>
      <Header title={t('Institutions', 'প্রতিষ্ঠান')} sub={t('Schools, colleges, madrasas, offices and NGOs buy seats; members join with the code. Org admins see only group totals for 10+ people.', 'স্কুল, কলেজ, মাদ্রাসা, অফিস ও এনজিও সিট কেনে; সদস্যরা কোড দিয়ে যোগ দেয়। প্রতিষ্ঠানের অ্যাডমিন শুধু ১০+ জনের দলের মোট দেখেন।')}>
        <button className="btn" onClick={() => setF({ name: '', kind: 'SCHOOL', seats: 20, seatPriceBdt: 100, vatPct: 15, vatNo: '', address: '', adminEmail: '', months: 12, trialDays: '' })}><Plus size={14} /> {t('New institution', 'নতুন প্রতিষ্ঠান')}</button>
      </Header>
      {error && <div className="err">{error}</div>}
      <div className="card tablewrap"><table>
        <thead><tr><th>{t('Institution', 'প্রতিষ্ঠান')}</th><th>{t('Code', 'কোড')}</th><th>{t('Seats', 'সিট')}</th><th>{t('Due', 'বকেয়া')}</th><th>{t('Status', 'অবস্থা')}</th><th>{t('Paid until', 'পরিশোধ পর্যন্ত')}</th></tr></thead>
        <tbody>{(data ?? []).map((o) => <tr key={o.id} className="click" onClick={() => setOpen(o.id)}><td><Building2 size={14} /> {o.name}<div className="sub" style={{ fontSize: 12 }}>{o.kind}</div></td><td><b>{o.code}</b></td><td>{o.used} / {o.seats}</td><td>{o.due ? tk(o.due) : '—'}</td><td><StatusPill v={o.status} /></td><td>{o.endsAt ? when(o.endsAt) : '—'}</td></tr>)}
          {data && !data.length && <tr><td colSpan={6} className="sub">{t('No institutions yet', 'এখনো কোনো প্রতিষ্ঠান নেই')}</td></tr>}</tbody></table></div>
      {f && <Drawer title={t('New institution', 'নতুন প্রতিষ্ঠান')} onClose={() => setF(null)}>
        <label className="f"><span>{t('Name', 'নাম')}</span><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="grid g2"><label className="f"><span>{t('Kind', 'ধরন')}</span><select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{['SCHOOL', 'COLLEGE', 'MADRASA', 'OFFICE', 'NGO', 'OTHER'].map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="f"><span>{t('Seats', 'সিট')}</span><input className="input" value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></label></div>
        <div className="grid g2"><label className="f"><span>{t('Price per seat per month (taka)', 'প্রতি সিট প্রতি মাস (টাকা)')}</span><input className="input" value={f.seatPriceBdt} onChange={(e) => setF({ ...f, seatPriceBdt: e.target.value })} /></label>
          <label className="f"><span>{t('VAT %', 'ভ্যাট %')}</span><input className="input" value={f.vatPct} onChange={(e) => setF({ ...f, vatPct: e.target.value })} /></label></div>
        <div className="grid g2"><label className="f"><span>{t('VAT / BIN number', 'ভ্যাট / বিআইএন নম্বর')}</span><input className="input" value={f.vatNo} onChange={(e) => setF({ ...f, vatNo: e.target.value })} /></label>
          <label className="f"><span>{t('Address', 'ঠিকানা')}</span><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label></div>
        <label className="f"><span>{t('Their admin (must have a DayScore account)', 'তাদের অ্যাডমিন (DayScore অ্যাকাউন্ট লাগবে)')}</span><input className="input" placeholder="principal@school.edu.bd" value={f.adminEmail} onChange={(e) => setF({ ...f, adminEmail: e.target.value })} /></label>
        <div className="grid g2"><label className="f"><span>{t('First invoice: months (empty = none, starts active)', 'প্রথম ইনভয়েস: মাস')}</span><input className="input" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} /></label>
          <label className="f"><span>{t('Free pilot days (optional)', 'ফ্রি পাইলটের দিন (ঐচ্ছিক)')}</span><input className="input" value={f.trialDays} onChange={(e) => setF({ ...f, trialDays: e.target.value })} /></label></div>
        <div className="sub" style={{ marginBottom: 12 }}>{t('With a first invoice the institution starts paused and turns on when the invoice is paid.', 'প্রথম ইনভয়েস থাকলে প্রতিষ্ঠানটি বন্ধ থেকে শুরু হয়, ইনভয়েস পরিশোধ হলে চালু হয়।')}</div>
        <button className="btn" onClick={create}>{t('Create', 'তৈরি করুন')}</button>
      </Drawer>}
      {open && <OrgDrawer id={open} toast={toast} onClose={() => { setOpen(null); reload(); }} />}
    </>
  );
}

function OrgDrawer({ id, toast, onClose }: { id: string; toast: (s: string) => void; onClose: () => void }) {
  const { data, reload } = useLoad<any>(`/admin/billing/orgs/${id}`);
  const [inv, setInv] = useState({ seats: '', months: '12', note: '' });
  if (!data) return null;
  const o = data.org;
  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast(ok); reload(); } catch (e: any) { toast(e.message); } };
  const patch = (d: any, ok: string) => act(() => api(`/admin/billing/orgs/${id}`, 'PATCH', d), ok);
  const rep = data.report;
  return (
    <Drawer title={o.name} onClose={onClose}>
      <div className="kv">
        <span>{t('Code', 'কোড')}</span><div><b>{o.code}</b></div>
        <span>{t('Admins', 'অ্যাডমিন')}</span><div>{data.admins.map((a: any) => `${a.name} (${a.email})`).join(', ')}</div>
        <span>{t('Seats used', 'ব্যবহৃত সিট')}</span><div>{data.used} / {o.seats}</div>
        <span>{t('Seat price', 'সিটের দাম')}</span><div>{tk(o.seatPriceBdt)} · VAT {o.vatPct}% {o.vatNo && `· ${o.vatNo}`}</div>
        <span>{t('Status', 'অবস্থা')}</span><div><StatusPill v={o.status} /> {o.endsAt && `${t('until', 'পর্যন্ত')} ${when(o.endsAt)}`}</div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn soft sm" onClick={() => { const s = prompt(t('New number of seats', 'নতুন সিট সংখ্যা'), String(o.seats)); if (s) patch({ seats: Number(s) }, t('Seats changed', 'সিট বদলানো হলো')); }}>{t('Change seats', 'সিট বদলান')}</button>
        {o.status === 'ACTIVE' ? <button className="btn ghost sm" onClick={() => patch({ status: 'PAUSED' }, t('Paused', 'বন্ধ করা হলো'))}>{t('Pause', 'বন্ধ')}</button> : <button className="btn ghost sm" onClick={() => patch({ status: 'ACTIVE' }, t('Active', 'চালু'))}>{t('Make active', 'চালু করুন')}</button>}
        <button className="btn ghost sm" onClick={() => download(`/admin/billing/orgs/${id}/seats.csv`, `${o.code}-seats.csv`).catch((e) => toast(e.message))}><Download size={14} /> CSV</button>
      </div>
      <h3 style={{ marginTop: 20 }}>{t('Group report (10+ people only)', 'দলের রিপোর্ট (শুধু ১০+ জন)')}</h3>
      {rep.overall ? <div className="tablewrap"><table><tbody>{[rep.overall, ...rep.groups].map((g: any) => <tr key={g.group}><td>{g.group}</td><td>{g.people} {t('people', 'জন')}</td><td>{g.activePct}% {t('active', 'সক্রিয়')}</td><td>{g.avgConsistency}% {t('consistency', 'ধারাবাহিকতা')}</td><td>{g.programsFinished} {t('programs', 'প্রোগ্রাম')}</td></tr>)}</tbody></table></div>
        : <div className="sub">{t('Fewer than 10 people: nothing is shown.', '১০ জনের কম: কিছু দেখানো হয় না।')}</div>}
      <h3 style={{ marginTop: 20 }}>{t('Invoices', 'ইনভয়েস')}</h3>
      <div className="row" style={{ marginBottom: 10 }}>
        <input className="input" style={{ maxWidth: 110 }} placeholder={t(`seats (${o.seats})`, `সিট (${o.seats})`)} value={inv.seats} onChange={(e) => setInv({ ...inv, seats: e.target.value })} />
        <input className="input" style={{ maxWidth: 110 }} placeholder={t('months', 'মাস')} value={inv.months} onChange={(e) => setInv({ ...inv, months: e.target.value })} />
        <input className="input" style={{ maxWidth: 200 }} placeholder={t('note', 'নোট')} value={inv.note} onChange={(e) => setInv({ ...inv, note: e.target.value })} />
        <button className="btn sm" onClick={() => act(() => api(`/admin/billing/orgs/${id}/invoices`, 'POST', { seats: inv.seats ? Number(inv.seats) : undefined, months: Number(inv.months || 12), note: inv.note }), t('Invoice created', 'ইনভয়েস তৈরি হলো'))}><CreditCard size={14} /> {t('New invoice', 'নতুন ইনভয়েস')}</button>
      </div>
      <div className="tablewrap"><table><tbody>{data.invoices.map((i: any) => <tr key={i.id}>
        <td><b>{i.number}</b><div className="sub" style={{ fontSize: 12 }}>{when(i.periodFrom)} – {when(i.periodTo)}</div></td>
        <td>{i.seats} × {tk(i.unitBdt)} × {i.months}<div className="sub" style={{ fontSize: 12 }}>{tk(i.subtotal)} + VAT {tk(i.vat)}</div></td><td><b>{tk(i.total)}</b></td><td><StatusPill v={i.status} /></td>
        <td>{i.status === 'DUE' && <div className="row"><button className="btn sm" onClick={() => { const note = prompt(t('Bank ref or note', 'ব্যাংক রেফ বা নোট')) ?? ''; act(() => api(`/admin/billing/invoices/${i.id}/paid`, 'POST', { note }), t('Marked paid', 'পরিশোধিত')); }}>{t('Mark paid', 'পরিশোধিত')}</button><button className="btn ghost sm" onClick={() => act(() => api(`/admin/billing/invoices/${i.id}/void`, 'POST'), t('Voided', 'বাতিল'))}>{t('Void', 'বাতিল')}</button></div>}</td>
      </tr>)}</tbody></table></div>
    </Drawer>
  );
}
