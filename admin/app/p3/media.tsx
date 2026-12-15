'use client';

import { Film, ImageOff, Link2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { API_BASE, api, apiBinary } from '@/lib/api';
import { Header, lx, t, useLoad } from '@/lib/ui';

/**
 * Activity videos (Phase 3 M35). Upload a short clip per activity: up to 20 s becomes a silent loop (under 2 MB), longer
 * becomes HLS at 540p. Or link an https .m3u8/.mp4 hosted elsewhere. The newest ready video replaces the older one.
 */
export function VideosPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/videos');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const processing = (data?.videos ?? []).some((v: any) => v.status === 'PROCESSING');
  useEffect(() => { if (!processing) return; const h = setInterval(reload, 4000); return () => clearInterval(h); }, [processing]);
  const bySlug = new Map<string, any[]>();
  for (const v of data?.videos ?? []) bySlug.set(v.itemSlug, [...(bySlug.get(v.itemSlug) ?? []), v]);
  const upload = async (slug: string, f?: File | null) => {
    if (!f) return;
    if (f.size > 80 * 1024 * 1024) return toast(t('Keep the file under 80 MB', 'ফাইল ৮০ MB-এর কম রাখুন'));
    setBusy(slug);
    try { await apiBinary(`/admin/videos/${encodeURIComponent(slug)}`, 'POST', f.type.startsWith('video/') ? f : new Blob([f], { type: 'video/mp4' })); toast(t('Uploaded. Processing…', 'আপলোড হয়েছে। প্রসেস হচ্ছে…')); reload(); }
    catch (e: any) { toast(e.message); } finally { setBusy(''); }
  };
  const link = async (slug: string) => {
    const url = prompt(t('https link to an .m3u8 or .mp4 file', '.m3u8 বা .mp4 ফাইলের https লিংক'));
    if (!url) return;
    try { await api(`/admin/videos/${encodeURIComponent(slug)}/url`, 'POST', { url }); reload(); } catch (e: any) { toast(e.message); }
  };
  const remove = async (id: string) => { if (!confirm(t('Delete this video?', 'ভিডিওটি মুছবেন?'))) return; try { await api(`/admin/videos/${id}`, 'DELETE'); reload(); } catch (e: any) { toast(e.message); } };
  const items = (data?.items ?? []).filter((i: any) => !q || i.slug.includes(q.toLowerCase()) || lx(i.name).toLowerCase().includes(q.toLowerCase()));
  const src = (s: string) => (s.startsWith('http') ? s : API_BASE + s);
  return (
    <>
      <Header title={t('Activity videos', 'অ্যাক্টিভিটির ভিডিও')} sub={t('Real videos shown in the player instead of the drawn animation. Short clips (≤20 s) loop silently; longer ones stream.', 'প্লেয়ারে আঁকা অ্যানিমেশনের বদলে আসল ভিডিও। ছোট ক্লিপ (≤২০ সে.) নিঃশব্দে ঘুরে চলে; বড়গুলো স্ট্রিম হয়।')}>
        <input className="input" style={{ width: 220 }} placeholder={t('Search activities', 'অ্যাক্টিভিটি খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
      </Header>
      {error && <div className="err">{error}</div>}
      {data && <p className="muted">{t(`${data.withVideo} of ${data.items.length} activities have a video.`, `${data.items.length}টির মধ্যে ${data.withVideo}টি অ্যাক্টিভিটিতে ভিডিও আছে।`)}</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>{t('Activity', 'অ্যাক্টিভিটি')}</th><th>{t('Video', 'ভিডিও')}</th><th /></tr></thead>
        <tbody>
          {items.slice(0, 200).map((i: any) => {
            const vs = bySlug.get(i.slug) ?? [];
            const live = vs.find((v) => v.id === i.mediaKey);
            return (
              <tr key={i.slug}>
                <td><b>{lx(i.name)}</b><div className="muted">{i.kind} · {i.slug}</div></td>
                <td>
                  {live && (live.kind === 'LOOP' ? <video src={src(live.src)} muted loop autoPlay playsInline style={{ width: 120, borderRadius: 8 }} /> : <span className="pill ok"><Film size={14} /> {live.kind} {live.durationSec ? `${Math.round(live.durationSec)} s` : ''}</span>)}
                  {vs.filter((v) => v.id !== i.mediaKey).map((v) => (
                    <div key={v.id} className="row" style={{ gap: 6, marginTop: 4 }}>
                      <span className={`pill ${v.status === 'FAILED' ? 'warn' : ''}`}>{v.status === 'PROCESSING' ? t('Processing…', 'প্রসেস হচ্ছে…') : v.status}{v.error ? `: ${v.error}` : ''}</span>
                      <button className="btn soft sm" onClick={() => remove(v.id)}><Trash2 size={14} /></button>
                    </div>
                  ))}
                  {!vs.length && <span className="muted">{t('Drawn animation', 'আঁকা অ্যানিমেশন')}</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <label className="btn sm" style={{ opacity: busy === i.slug ? 0.5 : 1 }}><Upload size={14} /> {busy === i.slug ? t('Uploading…', 'আপলোড হচ্ছে…') : t('Upload', 'আপলোড')}
                    <input type="file" accept="video/*" hidden disabled={!!busy} onChange={(e) => upload(i.slug, e.target.files?.[0])} /></label>{' '}
                  <button className="btn soft sm" onClick={() => link(i.slug)}><Link2 size={14} /></button>{' '}
                  {live && <button className="btn soft sm" onClick={() => remove(live.id)}><Trash2 size={14} /></button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </>
  );
}

function PrivateImg({ id }: { id: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    apiBinary(`/admin/chat-photos/${id}/image`, 'GET').then((r) => r.blob()).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(() => undefined);
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url ? <img src={url} alt="" style={{ width: 160, height: 160, objectFit: 'cover', borderRadius: 10 }} /> : <div style={{ width: 160, height: 160, borderRadius: 10, background: '#eee' }} />;
}

/** Circle chat photos (Phase 3 M35): reported photos are hidden until a moderator keeps or removes them. */
export function ChatPhotosPage({ toast }: { toast: (s: string) => void }) {
  const [status, setStatus] = useState('HIDDEN');
  const { data, error, reload } = useLoad<any>(`/admin/chat-photos?status=${status}`, [status]);
  const decide = async (id: string, action: 'keep' | 'remove') => { try { await api(`/admin/chat-photos/${id}`, 'POST', { action }); reload(); } catch (e: any) { toast(e.message); } };
  const tabs: [string, string][] = [['HIDDEN', t(`Reported (${data?.counts?.hidden ?? 0})`, `রিপোর্ট করা (${data?.counts?.hidden ?? 0})`)], ['UNCHECKED', t(`Not checked by AI (${data?.counts?.unchecked ?? 0})`, `AI যাচাই হয়নি (${data?.counts?.unchecked ?? 0})`)], ['ALL', t('All', 'সব')]];
  return (
    <>
      <Header title={t('Chat photos', 'চ্যাটের ছবি')} sub={t('Photos shared in circles. A report hides the photo at once; keep it or remove it here. The sender is told when a photo is removed.', 'সার্কেলে শেয়ার করা ছবি। রিপোর্ট হলে ছবি সাথে সাথে লুকানো হয়; এখানে রাখুন বা সরান। ছবি সরালে পাঠানো ব্যক্তিকে জানানো হয়।')} />
      <div className="row" style={{ gap: 8, marginBottom: 12 }}>{tabs.map(([k, l]) => <button key={k} className={`btn ${status === k ? '' : 'soft'} sm`} onClick={() => setStatus(k)}>{l}</button>)}</div>
      {error && <div className="err">{error}</div>}
      {data && !data.rows.length && <div className="card"><ShieldCheck size={16} /> {t('Nothing waiting.', 'কিছু অপেক্ষায় নেই।')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        {(data?.rows ?? []).map((r: any) => (
          <div className="card" key={r.id}>
            <PrivateImg id={r.id} />
            <div style={{ marginTop: 8 }}><b>{r.user?.name ?? '—'}</b><div className="muted">{r.circle} · {new Date(r.createdAt).toLocaleString()}</div>
              <div className="muted">{r.reports ? t(`${r.reports} report(s)`, `${r.reports}টি রিপোর্ট`) : ''} {r.check !== 'UNCHECKED' ? `· AI ${r.check}` : ''}</div></div>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              {r.status !== 'VISIBLE' && <button className="btn sm" onClick={() => decide(r.id, 'keep')}>{t('Keep', 'রাখুন')}</button>}
              <button className="btn soft sm" onClick={() => decide(r.id, 'remove')}><ImageOff size={14} /> {t('Remove', 'সরান')}</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Dish photos. One picture per dish; the server crops it to a small square WebP. The diet chart shows the picture, and
 * the food group icon where a dish has none.
 */
export function DishPhotosPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/dish-photos');
  const [q, setQ] = useState('');
  const [only, setOnly] = useState(false);
  const [busy, setBusy] = useState('');
  const upload = async (id: string, f?: File | null) => {
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast(t('Use a JPEG, PNG or WebP picture', 'JPEG, PNG বা WebP ছবি দিন'));
    if (f.size > 12 * 1024 * 1024) return toast(t('Keep the picture under 12 MB', 'ছবি ১২ MB-এর কম রাখুন'));
    setBusy(id);
    try { await apiBinary(`/admin/dish-photos/${encodeURIComponent(id)}`, 'POST', f); toast(t('Photo saved', 'ছবি সেভ হয়েছে')); reload(); }
    catch (e: any) { toast(e.message); } finally { setBusy(''); }
  };
  const remove = async (id: string) => { if (!confirm(t('Remove this photo? The app will show the icon again.', 'ছবিটি সরাবেন? অ্যাপে আবার আইকন দেখাবে।'))) return; try { await api(`/admin/dish-photos/${encodeURIComponent(id)}`, 'DELETE'); reload(); } catch (e: any) { toast(e.message); } };
  const rows = (data?.dishes ?? []).filter((d: any) => (!only || !d.imageKey) && (!q || d.id.includes(q.toLowerCase()) || lx(d.name).toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <Header title={t('Dish photos', 'রান্নার ছবি')} sub={t('Add one picture per dish. It is cropped to a square and made small for phones. Use only pictures you own or have a licence for.', 'প্রতিটি রান্নার জন্য একটি ছবি দিন। ছবি বর্গাকার করে ফোনের জন্য ছোট করা হয়। শুধু নিজের বা লাইসেন্স আছে এমন ছবি ব্যবহার করুন।')}>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> {t('Without photo', 'ছবি নেই')}</label>
        <input className="input" style={{ width: 220 }} placeholder={t('Search dishes', 'রান্না খুঁজুন')} value={q} onChange={(e) => setQ(e.target.value)} />
      </Header>
      {error && <div className="err">{error}</div>}
      {data && <p className="muted">{t(`${data.withPhoto} of ${data.dishes.length} dishes have a photo.`, `${data.dishes.length}টির মধ্যে ${data.withPhoto}টি রান্নায় ছবি আছে।`)}</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>{t('Dish', 'রান্না')}</th><th>{t('Photo', 'ছবি')}</th><th /></tr></thead>
        <tbody>
          {rows.map((d: any) => (
            <tr key={d.id}>
              <td><b>{lx(d.name)}</b><div className="muted">{d.id}{d.status !== 'PUBLISHED' ? ` · ${d.status}` : ''}</div></td>
              <td>{d.src ? <img src={API_BASE + d.src} alt="" width={64} height={64} style={{ borderRadius: 12, objectFit: 'cover', display: 'block' }} /> : <span className="muted"><ImageOff size={14} /> {t('Icon', 'আইকন')}</span>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <label className="btn sm" style={{ opacity: busy === d.id ? 0.5 : 1 }}><Upload size={14} /> {busy === d.id ? t('Uploading…', 'আপলোড হচ্ছে…') : d.src ? t('Replace', 'বদলান') : t('Upload', 'আপলোড')}
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!!busy} onChange={(e) => { upload(d.id, e.target.files?.[0]); e.target.value = ''; }} /></label>{' '}
                {d.src && <button className="btn soft sm" onClick={() => remove(d.id)}><Trash2 size={14} /></button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}

/** One picture per pregnancy week. Without one the app keeps the baby icon and the size comparison. */
export function WeekPicturesPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/week-pictures');
  const [busy, setBusy] = useState(0);
  const upload = async (week: number, f?: File | null) => {
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast(t('Use a JPEG, PNG or WebP picture', 'JPEG, PNG বা WebP ছবি দিন'));
    if (f.size > 12 * 1024 * 1024) return toast(t('Keep the picture under 12 MB', 'ছবি ১২ MB-এর কম রাখুন'));
    setBusy(week);
    try { await apiBinary(`/admin/week-pictures/${week}`, 'POST', f); toast(t('Picture saved', 'ছবি সেভ হয়েছে')); reload(); }
    catch (e: any) { toast(e.message); } finally { setBusy(0); }
  };
  const remove = async (week: number) => { if (!confirm(t('Remove this picture? The app will show the icon again.', 'ছবিটি সরাবেন? অ্যাপে আবার আইকন দেখাবে।'))) return; try { await api(`/admin/week-pictures/${week}`, 'DELETE'); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <>
      <Header title={t('Weekly baby pictures', 'সপ্তাহের বাচ্চার ছবি')} sub={t('One picture for each week of pregnancy, shown on her pregnancy home. It is cropped to a square. Use only pictures you own or have a licence for, and have a doctor check that each one fits its week.', 'গর্ভকালের প্রতি সপ্তাহের জন্য একটি ছবি, যা গর্ভকালের হোমে দেখায়। ছবি বর্গাকার করা হয়। শুধু নিজের বা লাইসেন্স আছে এমন ছবি দিন, আর প্রতিটি ছবি সেই সপ্তাহের সাথে মেলে কি না ডাক্তারকে দিয়ে দেখিয়ে নিন।')} />
      {error && <div className="err">{error}</div>}
      {data && <p className="muted">{t(`${data.withPicture} of ${data.weeks.length} weeks have a picture.`, `${data.weeks.length} সপ্তাহের মধ্যে ${data.withPicture}টিতে ছবি আছে।`)}</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>{t('Week', 'সপ্তাহ')}</th><th>{t('Size comparison', 'আকারের তুলনা')}</th><th>{t('Picture', 'ছবি')}</th><th /></tr></thead>
        <tbody>
          {(data?.weeks ?? []).map((w: any) => (
            <tr key={w.week}>
              <td><b>{w.week}</b>{w.status !== 'PUBLISHED' ? <span className="muted"> · {w.status}</span> : null}</td>
              <td>{lx(w.size)}</td>
              <td>{w.src ? <img src={API_BASE + w.src} alt="" width={64} height={64} style={{ borderRadius: 12, objectFit: 'cover', display: 'block' }} /> : <span className="muted"><ImageOff size={14} /> {t('Icon', 'আইকন')}</span>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <label className="btn sm" style={{ opacity: busy === w.week ? 0.5 : 1 }}><Upload size={14} /> {busy === w.week ? t('Uploading…', 'আপলোড হচ্ছে…') : w.src ? t('Replace', 'বদলান') : t('Upload', 'আপলোড')}
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!!busy} onChange={(e) => { upload(w.week, e.target.files?.[0]); e.target.value = ''; }} /></label>{' '}
                {w.src && <button className="btn soft sm" onClick={() => remove(w.week)}><Trash2 size={14} /></button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}
