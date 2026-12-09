'use client';

import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

// ---- Language (shared by every admin page) ----
export let LANG: 'en' | 'bn' = 'en';
export const setLang = (l: 'en' | 'bn') => { LANG = l; };
export const t = (en: string, bn: string) => (LANG === 'bn' ? bn : en);
/** Server texts come as { en, bn }. */
export const lx = (v: any): string => (v && typeof v === 'object' ? v[LANG] ?? v.en ?? v.bn ?? '' : v == null ? '' : String(v));
export const isText = (v: any) => v && typeof v === 'object' && !Array.isArray(v) && ('en' in v || 'bn' in v) && Object.keys(v).every((k) => k === 'en' || k === 'bn');
export const when = (v?: string | null) => (v ? new Date(v).toLocaleString(LANG === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const nice = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
// ---- Small pieces ---------------------------------------------------------------------------------------------------
export function useLoad<T>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError('');
    api<T>(path).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1) };
}
export function StatusPill({ v }: { v: any }) {
  const s = String(v);
  const cls = ['PUBLISHED', 'ACTIVE', 'true', 'SENT', 'PREMIUM', 'HEALTHY', 'PAID', 'DONE'].includes(s) ? 'ok' : ['DRAFT', 'SCHEDULED', 'PENDING', 'DUE', 'TRIAL', 'GRACE', 'MANUAL', 'PAUSED'].includes(s) ? 'warn' : ['REVIEW'].includes(s) ? 'info' : ['BLOCKED', 'DELETED', 'false', 'FAILED', 'REVOKED', 'EXPIRED', 'REFUNDED', 'ENDED'].includes(s) ? 'bad' : '';
  return <span className={`pill ${cls}`}>{s === 'true' ? t('On', 'চালু') : s === 'false' ? t('Off', 'বন্ধ') : nice(s.toLowerCase())}</span>;
}
export function Cell({ k, v }: { k: string; v: any }) {
  if (v == null || v === '') return <span className="sub">—</span>;
  if (typeof v === 'boolean' || ['status', 'plan', 'role'].includes(k)) return <StatusPill v={v} />;
  if (isText(v)) return <>{lx(v)}</>;
  if (typeof v === 'object') return <span className="sub">{JSON.stringify(v).slice(0, 60)}</span>;
  if (/At$/.test(k)) return <>{when(v)}</>;
  return <>{String(v)}</>;
}
export function Header({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (<div className="head"><div><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>{children}</div>);
}
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="row spread" style={{ marginBottom: 16 }}><h1 style={{ fontSize: 20 }}>{title}</h1><button className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        {children}
      </div>
    </div>
  );
}

