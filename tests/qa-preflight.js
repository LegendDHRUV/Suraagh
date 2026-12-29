const args = process.argv.slice(2);
const flag = (name, fallback = '') => {
  const i = args.indexOf(name);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = flag('--base', 'http://127.0.0.1:8787').replace(/\/$/, '');
const LINK_URL = flag('--link');

const CRAWLERS = [
  'WhatsApp/2.23.20.0',
  'facebookexternalhit/1.1'
];

let failed = 0;

function report(ok, name, detail = '') {
  if (!ok) failed++;
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`); }

for (const path of ['/', '/shield.html', '/view.html', '/sw.js', '/api/health']) {
  try {
    const res = await fetch(`${BASE}${path}`);
    report(res.ok, `GET ${path}`, `status ${res.status}`);
  } catch (err) {
    report(false, `GET ${path}`, err.message);
  }
}

const shieldRes = await fetch(`${BASE}/shield.html`); report(Boolean(shieldRes.headers.get('content-security-policy')), 'CSP header present');
report((shieldRes.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff', 'X-Content-Type-Options: nosniff');

const swCode = await (await fetch(`${BASE}/sw.js`)).text(); report(/shield\.html|\/shield/.test(swCode), 'sw.js caches ID Shield for offline mode');
report(/\/api\//.test(swCode), 'sw.js bypasses /api/ routes');

const previewTarget = (LINK_URL || `${BASE}/view.html`).split('#')[0];
for (const ua of CRAWLERS) {
  const res = await fetch(previewTarget, { headers: { 'User-Agent': ua } });
  const html = await res.text();
  report(res.ok && /property=["']og:title["']/i.test(html), `WhatsApp bot preview (${ua})`);
}

console.log(`\nResult: ${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}`); process.exit(failed === 0 ? 0 : 1);
