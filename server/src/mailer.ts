/** Email sending through the admin's provider (Admin -> Integrations -> Email sending). Plain HTTPS calls, no SDK. */
export type MailCfg = { mode: string; ready: boolean; values: Record<string, string> };

function sender(from: string): { email: string; name?: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1] || undefined, email: m[2] } : { email: from.trim() };
}

export async function sendMail(cfg: MailCfg, to: string, subject: string, text: string, html?: string): Promise<boolean> {
  const v = cfg.values;
  const provider = (v.provider || 'resend').toLowerCase().trim();
  const from = sender(v.from);
  const body = html ?? text.split('\n').map((l) => `<p>${l.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!)}</p>`).join('');
  let r: Response | null = null;
  if (provider === 'sendgrid') {
    r = await fetch('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { Authorization: `Bearer ${v.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ personalizations: [{ to: [{ email: to }] }], from, subject, content: [{ type: 'text/plain', value: text }, { type: 'text/html', value: body }] }) }).catch(() => null);
  } else if (provider === 'brevo') {
    r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': v.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: from, to: [{ email: to }], subject, textContent: text, htmlContent: body }) }).catch(() => null);
  } else {
    r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${v.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: v.from, to: [to], subject, text, html: body }) }).catch(() => null);
  }
  return !!r?.ok;
}

/** The code email in the person's language. */
export function codeMail(locale: string, purpose: 'VERIFY' | 'RESET', code: string) {
  const bn = locale !== 'en';
  if (purpose === 'VERIFY') return bn
    ? { subject: `DayScore যাচাই কোড: ${code}`, text: `আপনার ইমেইল যাচাই করতে এই কোডটি অ্যাপে লিখুন: ${code}\nকোডটি ১৫ মিনিট কাজ করবে। আপনি অ্যাকাউন্ট না খুলে থাকলে এই ইমেইলটি উপেক্ষা করুন।` }
    : { subject: `Your DayScore code: ${code}`, text: `Enter this code in the app to confirm your email: ${code}\nIt works for 15 minutes. If you did not sign up, you can ignore this email.` };
  return bn
    ? { subject: `DayScore পাসওয়ার্ড রিসেট কোড: ${code}`, text: `পাসওয়ার্ড বদলাতে এই কোডটি অ্যাপে লিখুন: ${code}\nকোডটি ১৫ মিনিট কাজ করবে। আপনি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন।` }
    : { subject: `DayScore password reset code: ${code}`, text: `Enter this code in the app to set a new password: ${code}\nIt works for 15 minutes. If you did not ask for this, you can ignore this email.` };
}
