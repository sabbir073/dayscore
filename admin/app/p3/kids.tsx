'use client';

import { Baby, CheckCircle2, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { Header, t, useLoad, when } from '@/lib/ui';

const IND: Record<string, [string, string]> = {
  wfa: ['Weight for age', 'বয়স অনুযায়ী ওজন'], lhfa: ['Length/height for age (0-5)', 'বয়স অনুযায়ী উচ্চতা (০-৫)'], hfa: ['Height for age (5-19)', 'বয়স অনুযায়ী উচ্চতা (৫-১৯)'],
  hcfa: ['Head circumference', 'মাথার পরিধি'], bfa: ['BMI for age', 'বয়স অনুযায়ী বিএমআই'], wfl: ['Weight for length', 'দৈর্ঘ্য অনুযায়ী ওজন'], wfh: ['Weight for height', 'উচ্চতা অনুযায়ী ওজন'],
};
const count = (rows: any[] = [], status: string) => rows.find((r) => r.status === status)?._count ?? 0;

/** Child growth data: the WHO tables need one medical sign-off; schedules and milestones go through the review queue. */
export function KidsPage({ toast }: { toast: (s: string) => void }) {
  const { data, error, reload } = useLoad<any>('/admin/kids');
  const std = data?.standards;
  const approve = async () => {
    const note = prompt(t('Note for the audit log (optional)', 'অডিট লগের জন্য নোট (ঐচ্ছিক)')) ?? '';
    try { await api('/admin/kids/standards/approve', 'POST', { note }); toast(t('WHO tables approved', 'WHO টেবিল অনুমোদিত')); reload(); } catch (e: any) { toast(e.message); }
  };
  const byInd: Record<string, number> = {};
  for (const r of data?.tables ?? []) byInd[r.indicator] = (byInd[r.indicator] ?? 0) + r._count;
  return (
    <>
      <Header title={t('Child growth data', 'শিশুর বৃদ্ধির ডেটা')} sub={t('WHO growth standards, the vaccine schedule, milestones and alert rules. Until a medical reviewer approves them, parents see a "pending review" note.', 'WHO বৃদ্ধির মানদণ্ড, টিকার সূচি, মাইলস্টোন ও সতর্কতার নিয়ম। চিকিৎসা-যাচাইকারী অনুমোদন না দেওয়া পর্যন্ত অভিভাবকেরা "যাচাই বাকি" নোট দেখেন।')} />
      {error && <div className="err">{error}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row spread">
          <b><Baby size={16} /> {t('WHO growth tables', 'WHO বৃদ্ধির টেবিল')}</b>
          <span className={`pill ${std?.status === 'PUBLISHED' ? 'ok' : 'warn'}`}>{std?.status === 'PUBLISHED' ? t('Approved', 'অনুমোদিত') : t('Pending review', 'যাচাই বাকি')}</span>
        </div>
        <div className="sub" style={{ marginTop: 6 }}>{std?.source ?? 'WHO Child Growth Standards 2006 (0-5 y) and WHO Growth Reference 2007 (5-19 y)'}</div>
        {std?.reviewedAt && <div className="sub" style={{ fontSize: 12 }}>{t('Approved', 'অনুমোদিত')}: {when(std.reviewedAt)}{std.note ? ` · ${std.note}` : ''}</div>}
        <div className="tablewrap" style={{ marginTop: 10 }}><table><tbody>
          {Object.entries(IND).map(([k, l]) => <tr key={k}><td>{t(l[0], l[1])}</td><td style={{ textAlign: 'right' }}>{(byInd[k] ?? 0).toLocaleString()} {t('rows', 'সারি')}</td></tr>)}
        </tbody></table></div>
        {std?.status !== 'PUBLISHED' && <button className="btn" style={{ marginTop: 10 }} onClick={approve}><CheckCircle2 size={16} /> {t('I checked them: approve', 'যাচাই করেছি: অনুমোদন দিন')}</button>}
      </div>
      <div className="grid g2">
        {([['vaccines', ['Vaccine schedule', 'টিকার সূচি']], ['milestones', ['Milestones', 'মাইলস্টোন']], ['rules', ['Growth alert rules', 'বৃদ্ধির সতর্কতার নিয়ম']]] as const).map(([k, l]) => (
          <div key={k} className="card">
            <b><ShieldCheck size={16} /> {t(l[0], l[1])}</b>
            <div className="sub" style={{ marginTop: 6 }}>{t('Published', 'প্রকাশিত')}: {count(data?.[k], 'PUBLISHED')} · {t('Waiting for review', 'যাচাইয়ের অপেক্ষায়')}: {count(data?.[k], 'REVIEW')} · {t('Draft', 'খসড়া')}: {count(data?.[k], 'DRAFT')}</div>
          </div>
        ))}
      </div>
      <div className="sub" style={{ marginTop: 12 }}>{t('Edit items under More → Vaccine schedule, Milestones, Growth alert rules and Play ideas. Approve them in the Review queue.', 'আইটেম বদলান: আরও → টিকার সূচি, মাইলস্টোন, বৃদ্ধির সতর্কতা ও খেলার আইডিয়া। অনুমোদন দিন যাচাইয়ের সারিতে।')}</div>
    </>
  );
}
