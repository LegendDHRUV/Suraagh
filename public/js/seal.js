import { initChrome } from './common.js';
initChrome('Check a Live Seal');
const out = document.getElementById('out');
const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const id = new URLSearchParams(location.search).get('id') || '';
const res = await fetch(`/api/seal/${encodeURIComponent(id)}`, { cache: 'no-store' }).catch(() => null);
if (!res?.ok) out.textContent = 'This seal was not found. Do not rely on this copy; ask the owner.';
else {
  const s = await res.json();
  out.replaceChildren(
    line('h2', s.cancelled ? '✕ Cancelled by the owner. Do not accept.' : '✓ Active copy'),
    line('p', `Issued to: ${s.to}`), line('p', `Purpose: ${s.purpose}`),
    line('p', `Code ${s.code}, created ${new Date(s.created * 1000).toLocaleDateString('en-IN')}`));
}
