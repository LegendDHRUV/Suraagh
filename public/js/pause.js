import { initChrome, toast } from './common.js';
initChrome('Pause');
import { analyze } from './scam-rules.js';
import { extractUrls } from './scrub.js';
const $ = id => document.getElementById(id);
const rand = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const id = new URLSearchParams(location.search).get('r');
const mine = () => { try { return localStorage.getItem('pause-' + id); } catch { return null; } };
$('make').onclick = async () => {
  const text = $('info').value.trim(), res0 = analyze(text, extractUrls(text));
  const risk = res0.score ? `Risk ${res0.score}/100: ${res0.reasons.map(x => x.label).join('; ')}` : 'No strong warning signs found. That does not prove it is safe.';
  const info = text && `${text.replace(/\d{6,}/g, '••••••')}\n\n${risk}`, r = rand(), key = rand();
  if (!info) return toast('Write what is being asked.', 'bad');
  const res = await fetch('/api/pause', { method: 'POST', body: JSON.stringify({ id: r, key, info, circle: localStorage.getItem('guardian') }) }).catch(() => null);
  if (!res?.ok) return toast('Could not create it. Call your person instead.', 'bad');
  try { localStorage.setItem('pause-' + r, key); } catch {}
  location.search = '?r=' + r;
};
async function load(answer) {
  const res = await fetch('/api/pause/' + id, answer ? { method: 'POST', headers: { 'x-owner-key': mine() || '' }, body: JSON.stringify({ answer }) } : { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) { $('state').textContent = 'No answer available. Do not pay yet.'; return; }
  const d = await res.json();
  $('text').textContent = d.info;
  $('state').textContent = d.answer === 'stop' ? 'STOP. Do not pay.' : d.answer === 'ok' ? 'They said go ahead.' : 'Waiting. Do not pay yet.';
  $('share').classList.toggle('hidden', !mine() || Boolean(d.answer));
  $('decide').classList.toggle('hidden', Boolean(mine()) || Boolean(d.answer));
}
if (id && /^[a-f0-9]{32}$/.test(id)) {
  $('ask').classList.add('hidden');
  $('view').classList.remove('hidden');
  $('wa').href = 'https://wa.me/?text=' + encodeURIComponent('Before I pay, please check this: ' + location.href);
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => load(b.dataset.a));
  load();
  setInterval(load, 4000);
}
