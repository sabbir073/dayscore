'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Drawer, Header, isText, nice, t, useLoad, when } from '@/lib/ui';

/**
 * Master Prompt L.2 (M54): one place for every setting the app and server read. Each has a form made from its own
 * fields, a history, and roll-back. A saved change reaches phones within a minute, with no release.
 */
export function ControlsPage({ me, toast }: { me: { role: string }; toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/settings');
  const [open, setOpen] = useState<any | null>(null);
  const [q, setQ] = useState('');
  const rows: any[] = (data?.settings ?? []).filter((s: any) => !q || `${s.label} ${s.note} ${s.key} ${s.page}`.toLowerCase().includes(q.toLowerCase()));
  const pages = [...new Set(rows.map((r) => r.page))];
  return (
    <>
      <Header title={t('App controls', 'অ্যাপ কন্ট্রোল')} sub={t('Every number, time, limit, list and text the app reads. Change it here and phones get it within a minute. Each change is kept in the history and can be rolled back.', 'অ্যাপ যে সংখ্যা, সময়, সীমা, তালিকা ও লেখা পড়ে তার সব। এখানে বদলালে এক মিনিটের মধ্যে ফোনে পৌঁছায়। প্রতিটি পরিবর্তন ইতিহাসে থাকে এবং ফেরানো যায়।')}>
        <input className="input" style={{ width: 240 }} placeholder={t('Search settings', 'সেটিংস খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
      </Header>
      {error && <div className="err">{error}</div>}
      {pages.map((pg) => (
        <div className="card" key={pg} style={{ marginBottom: 12 }}>
          <b>{pg}</b>
          <div className="tablewrap" style={{ marginTop: 8 }}><table><tbody>
            {rows.filter((r) => r.page === pg).map((r) => (
              <tr key={r.key} className="click" onClick={() => setOpen(r)}>
                <td style={{ width: '32%' }}><b>{r.label}</b><div className="sub" style={{ fontSize: 12 }}>{r.key}</div></td>
                <td className="sub" style={{ whiteSpace: 'normal' }}>{r.note}</td>
                <td style={{ width: 170, textAlign: 'right' }}>
                  {r.readOnly ? <span className="pill">{t('system', 'সিস্টেম')}</span> : r.owner ? <span className="pill warn">{t('owner only', 'শুধু মালিক')}</span> : null}
                  {!r.saved && !r.readOnly && <span className="pill info" style={{ marginLeft: 4 }}>{t('default', 'ডিফল্ট')}</span>}
                  {r.draft && <span className="pill warn" style={{ marginLeft: 4 }}>{t('draft', 'খসড়া')}</span>}
                  <div className="sub" style={{ fontSize: 12 }}>{r.changedAt ? when(r.changedAt) : ''}</div>
                </td>
              </tr>))}
          </tbody></table></div>
        </div>))}
      {!!data?.unlisted?.length && <div className="note warn"><b>{t('Rows without an editor', 'এডিটর ছাড়া সারি')}</b>{data.unlisted.join(', ')}</div>}
      {open && <SettingDrawer s={open} canEdit={!open.readOnly && ['ADMIN', 'SUPER_ADMIN'].includes(me.role) && (!open.owner || me.role === 'SUPER_ADMIN')} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} toast={toast} />}
    </>
  );
}

function SettingDrawer({ s, canEdit, onClose, onSaved, toast }: { s: any; canEdit: boolean; onClose: () => void; onSaved: () => void; toast: (m: string) => void }) {
  // Editing continues from the draft when there is one.
  const [v, setV] = useState<any>(s.draft ? s.draft.value : s.value);
  const [draft, setDraft] = useState<any | null>(s.draft ?? null);
  const [raw, setRaw] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hist = useLoad<any[]>(`/admin/settings/${encodeURIComponent(s.key)}/history`);
  const save = async () => {
    let value = v;
    if (raw !== null) { try { value = JSON.parse(raw); } catch { return toast(t('The JSON is not valid', 'JSON ঠিক নেই')); } }
    setBusy(true);
    try { await api(`/admin/settings/${encodeURIComponent(s.key)}`, 'PUT', { value }); toast(t('Saved. Phones get it within a minute.', 'সেভ হয়েছে। এক মিনিটের মধ্যে ফোনে পৌঁছাবে।')); onSaved(); } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  const current = (): any | undefined => {
    if (raw === null) return v;
    try { return JSON.parse(raw); } catch { toast(t('The JSON is not valid', 'JSON ঠিক নেই')); return undefined; }
  };
  const saveDraft = async () => {
    const value = current();
    if (value === undefined) return;
    setBusy(true);
    try {
      const r = await api(`/admin/settings/${encodeURIComponent(s.key)}/draft`, 'PUT', { value });
      setDraft(r.draft ? { value, changes: r.changes, at: new Date().toISOString(), by: null } : null);
      toast(r.draft ? t('Draft saved. Not live yet: check the changes below, then publish.', 'খসড়া সেভ হয়েছে। এখনো লাইভ নয়: নিচে পরিবর্তন দেখে পাবলিশ করুন।') : t('Nothing differs from the live value.', 'লাইভ মানের সাথে কোনো পার্থক্য নেই।'));
    } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  const publish = async () => {
    if (!confirm(t('Make this draft live for everyone?', 'এই খসড়া সবার জন্য লাইভ করবেন?'))) return;
    setBusy(true);
    try { await api(`/admin/settings/${encodeURIComponent(s.key)}/publish`, 'POST'); toast(t('Published. Phones get it within a minute.', 'পাবলিশ হয়েছে। এক মিনিটের মধ্যে ফোনে পৌঁছাবে।')); onSaved(); } catch (e: any) { toast(e.message); }
    setBusy(false);
  };
  const discard = async () => {
    if (!confirm(t('Throw this draft away?', 'এই খসড়া বাদ দেবেন?'))) return;
    try { await api(`/admin/settings/${encodeURIComponent(s.key)}/draft`, 'DELETE'); toast(t('Draft removed', 'খসড়া বাদ দেওয়া হয়েছে')); onSaved(); } catch (e: any) { toast(e.message); }
  };
  const show = (x: any) => (x === null || x === undefined ? '–' : typeof x === 'object' ? JSON.stringify(x).slice(0, 90) : String(x));
  const back = async (id: string) => {
    if (!confirm(t('Put back the value from before this change?', 'এই পরিবর্তনের আগের মান ফিরিয়ে আনবেন?'))) return;
    try { await api(`/admin/settings/${encodeURIComponent(s.key)}/rollback/${id}`, 'POST'); toast(t('Rolled back', 'ফেরানো হয়েছে')); onSaved(); } catch (e: any) { toast(e.message); }
  };
  return (
    <Drawer title={s.label} onClose={onClose}>
      <div className="sub" style={{ marginBottom: 14 }}>{s.note}</div>
      {!canEdit && <div className="note info" style={{ marginBottom: 14 }}>{s.readOnly ? t('Kept by the system; shown for reference.', 'সিস্টেম নিজে রাখে; শুধু দেখার জন্য।') : t('You can look, but only the owner can change this.', 'দেখতে পারবেন, তবে শুধু মালিক বদলাতে পারেন।')}</div>}
      {s.readOnly ? <pre style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{JSON.stringify(s.value, null, 1).slice(0, 4000)}</pre>
        : raw !== null ? <textarea className="input" style={{ minHeight: 360, fontFamily: 'monospace', fontSize: 12 }} value={raw} onChange={(e) => setRaw(e.target.value)} />
          : <ValueEdit v={v} onChange={setV} depth={0} />}
      {draft && (
        <div className="note warn" style={{ marginTop: 16 }}>
          <b>{t('Draft, not live yet', 'খসড়া, এখনো লাইভ নয়')}</b>
          <div className="sub" style={{ fontSize: 12, marginBottom: 6 }}>{draft.by ? `${draft.by} · ` : ''}{when(draft.at)} · {t('Admin and QA test accounts already see this in the app. Rules the server applies (limits, reminder budgets) start only after you publish.', 'অ্যাডমিন ও QA টেস্ট অ্যাকাউন্ট অ্যাপে এটি এখনই দেখছে। সার্ভারের নিয়ম (সীমা, রিমাইন্ডার বাজেট) পাবলিশের পরেই চালু হয়।')}</div>
          <div className="tablewrap"><table><thead><tr><th>{t('Field', 'ঘর')}</th><th>{t('Live now', 'এখন লাইভ')}</th><th>{t('Draft', 'খসড়া')}</th></tr></thead><tbody>
            {(draft.changes ?? []).slice(0, 40).map((c: any) => (<tr key={c.path}><td><b>{c.path}</b></td><td className="sub" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{show(c.before)}</td><td style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{show(c.after)}</td></tr>))}
          </tbody></table></div>
          {canEdit && (<div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn" disabled={busy} onClick={publish}>{t('Publish draft', 'খসড়া পাবলিশ করুন')}</button>
            <button className="btn ghost" disabled={busy} onClick={discard}>{t('Discard draft', 'খসড়া বাদ দিন')}</button>
          </div>)}
        </div>)}
      {canEdit && (<div className="row" style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        <button className="btn" disabled={busy} onClick={saveDraft}>{t('Save as draft', 'খসড়া হিসেবে সেভ')}</button>
        <button className="btn soft" disabled={busy} onClick={save}>{t('Save and go live now', 'সেভ করে এখনই লাইভ')}</button>
        <button className="btn ghost" onClick={() => (raw === null ? setRaw(JSON.stringify(v, null, 2)) : (() => { try { setV(JSON.parse(raw)); setRaw(null); } catch { toast(t('The JSON is not valid', 'JSON ঠিক নেই')); } })())}>{raw === null ? t('Edit as text (JSON)', 'টেক্সট হিসেবে (JSON)') : t('Back to the form', 'ফর্মে ফিরুন')}</button>
      </div>)}
      <div style={{ marginTop: 24 }}><b>{t('History', 'ইতিহাস')}</b>
        {hist.data?.length === 0 && <div className="sub">{t('No changes yet.', 'এখনো কোনো পরিবর্তন নেই।')}</div>}
        {hist.data?.map((h) => (
          <div key={h.id} className="row spread" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', gap: 8 }}>
            <span style={{ minWidth: 0 }}><span className="pill">{h.action}</span> <span className="sub">{when(h.at)}{h.by ? ` · ${h.by}` : ''}</span><div className="sub" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 330 }}>{diff(h.before, h.after)}</div></span>
            {canEdit && h.before != null && <button className="btn ghost sm" onClick={() => back(h.id)}>{t('Roll back', 'ফেরান')}</button>}
          </div>))}
      </div>
    </Drawer>
  );
}

/** A short "what changed" line: the first top-level fields that differ. */
function diff(a: any, b: any): string {
  if (a == null) return t('first value', 'প্রথম মান');
  if (typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a)) return `${JSON.stringify(a)?.slice(0, 40)} → ${JSON.stringify(b)?.slice(0, 40)}`;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b ?? {})])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b?.[k]));
  return keys.slice(0, 3).map((k) => `${k}: ${JSON.stringify(a[k])?.slice(0, 24)} → ${JSON.stringify(b?.[k])?.slice(0, 24)}`).join(' · ') || t('no difference', 'পার্থক্য নেই');
}

const blankLike = (x: any): any => (Array.isArray(x) ? [] : isText(x) ? { bn: '', en: '' } : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, blankLike(v)])) : typeof x === 'number' ? 0 : typeof x === 'boolean' ? false : '');

/** A form drawn from the value itself: numbers, switches, texts (Bangla and English side by side), groups and lists. */
function ValueEdit({ v, onChange, depth }: { v: any; onChange: (v: any) => void; depth: number }) {
  if (typeof v === 'number') return <input className="input" type="number" step="any" value={v} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />;
  if (typeof v === 'boolean') return <button className={`toggle ${v ? 'on' : ''}`} onClick={() => onChange(!v)} aria-pressed={v} />;
  if (typeof v === 'string' || v == null) return (v ?? '').length > 70 ? <textarea className="input" value={v ?? ''} onChange={(e) => onChange(e.target.value)} /> : <input className="input" value={v ?? ''} onChange={(e) => onChange(e.target.value)} />;
  if (isText(v)) return (<div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 8 }}>{(['bn', 'en'] as const).map((l) => <input key={l} className="input" placeholder={l === 'bn' ? 'বাংলা' : 'English'} value={v[l] ?? ''} onChange={(e) => onChange({ ...v, [l]: e.target.value })} />)}</div>);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x === 'string' || typeof x === 'number')) {
      const nums = v.length > 0 && v.every((x) => typeof x === 'number');
      return <textarea className="input" value={v.join('\n')} placeholder={t('One per line', 'প্রতি লাইনে একটি')} onChange={(e) => onChange(e.target.value.split('\n').map((x) => (nums ? Number(x) : x)).filter((x, i, all) => x !== '' || i === all.length - 1))} />;
    }
    if (depth >= 3) return <Json v={v} onChange={onChange} />;
    const move = (i: number, d: number) => { const n = [...v]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
    return (<div>
      {v.map((item, i) => (
        <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, marginBottom: 8, background: 'var(--surface)' }}>
          <div className="row spread" style={{ marginBottom: 6 }}><span className="sub">{i + 1}</span>
            <span className="row" style={{ gap: 4 }}>
              <button className="btn ghost sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Up"><ArrowUp size={13} /></button>
              <button className="btn ghost sm" disabled={i === v.length - 1} onClick={() => move(i, 1)} aria-label="Down"><ArrowDown size={13} /></button>
              <button className="btn ghost sm" onClick={() => onChange(v.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 size={13} /></button>
            </span></div>
          <ValueEdit v={item} onChange={(n) => onChange(v.map((x, j) => (j === i ? n : x)))} depth={depth + 1} />
        </div>))}
      <button className="btn soft sm" onClick={() => onChange([...v, blankLike(v[v.length - 1] ?? '')])}><Plus size={13} /> {t('Add', 'যোগ')}</button>
    </div>);
  }
  if (depth >= 4) return <Json v={v} onChange={onChange} />;
  const entries = Object.entries(v);
  const small = entries.every(([, x]) => typeof x !== 'object' || x === null);
  return (<div className={small && depth > 0 ? 'grid' : undefined} style={small && depth > 0 ? { gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 } : undefined}>
    {entries.map(([k, x]) => (
      <label key={k} className="f" style={small && depth > 0 ? { marginBottom: 0 } : undefined} onClick={(e) => typeof x === 'boolean' && e.preventDefault()}>
        <span>{nice(k)}</span><ValueEdit v={x} onChange={(n) => onChange({ ...v, [k]: n })} depth={depth + 1} />
      </label>))}
  </div>);
}
function Json({ v, onChange }: { v: any; onChange: (v: any) => void }) {
  const [s, setS] = useState(JSON.stringify(v, null, 1));
  const [bad, setBad] = useState(false);
  return <textarea className="input" style={{ fontFamily: 'monospace', fontSize: 12, borderColor: bad ? 'var(--danger)' : undefined }} value={s} onChange={(e) => { setS(e.target.value); try { onChange(JSON.parse(e.target.value)); setBad(false); } catch { setBad(true); } }} />;
}
