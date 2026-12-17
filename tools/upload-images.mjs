// Uploads the dish photos and weekly baby pictures listed in images-145.tsv (kind<TAB>target<TAB>url).
// Run inside the API container:  docker exec dayscore-api node /tmp/upload-images.mjs /tmp/images-145.tsv
// It logs in with ADMIN_EMAIL / ADMIN_PASSWORD from the container's environment and never prints them.
import { readFileSync } from 'node:fs';
const file = process.argv[2] ?? 'images-145.tsv';
const api = process.env.API ?? `http://127.0.0.1:${process.env.PORT ?? 3000}/v1`;
const email = process.env.ADMIN_EMAIL ?? 'admin@dayscore.app';
const login = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: process.env.ADMIN_PASSWORD }) });
if (!login.ok) { console.error('Admin login failed', login.status); process.exit(1); }
const { accessToken } = await login.json();
const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
let ok = 0, bad = 0;
for (const [kind, target, url] of rows) {
  const path = kind === 'd' ? `admin/dish-photos/${target}` : `admin/week-pictures/${target}`;
  try {
    const img = await fetch(url);
    if (!img.ok) throw new Error(`download ${img.status}`);
    const buf = Buffer.from(await img.arrayBuffer());
    const r = await fetch(`${api}/${path}`, { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': img.headers.get('content-type') ?? 'image/png' }, body: buf });
    if (!r.ok) throw new Error(`upload ${r.status} ${(await r.text()).slice(0, 120)}`);
    ok++;
  } catch (e) { bad++; console.log(`FAIL ${kind} ${target}: ${e.message}`); }
}
console.log(`Done: ${ok} uploaded, ${bad} failed`);
