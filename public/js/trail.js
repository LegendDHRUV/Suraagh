import { initChrome, toast } from './common.js';
import { load, save, dueAt, isDue } from './ledger.js';
import { segbar } from './segbar.js';
initChrome('ID Trail');

const $ = id => document.getElementById(id);
const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const btn = (text, fn) => { const b = el('button', text, 'btn btn-secondary btn-sm'); b.type = 'button'; b.onclick = fn; return b; };
const day = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const summaryText = list => {
  const old = list.filter(e => !e.deleted && Date.now() - e.date > 180 * 86400000).length;
  return `You've shared your ID ${list.length} time(s). ${old} copies are over 6 months old.`;
};
function download(name, type, text) {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function update(code, patch) {
  save(load().map(e => e.code === code ? { ...e, ...patch } : e));
  render();
}
const message = (e, hi) => hi
  ? `Namaste, maine ${day(e.date)} ko apni ID ki copy di thi (${e.purpose}, code ${e.code}). Kaam ho gaya ho to please us copy ko delete karke confirm kar dijiye. Dhanyavaad.`
  : `Hello, on ${day(e.date)} I shared a copy of my ID with you (${e.purpose}, code ${e.code}). If it is no longer needed, please delete it and confirm. Thank you.`;
function calendar(e) {
  const d = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  const esc = s => s.replace(/[\\;,]/g, '\\$&');
  download(`${e.code}.ics`, 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Suraagh//ID Trail//EN', 'BEGIN:VEVENT',
    `UID:${e.code}@suraagh`, `DTSTAMP:${d(Date.now())}T000000Z`, `DTSTART;VALUE=DATE:${d(dueAt(e))}`,
    `SUMMARY:${esc(`Ask ${e.to} to delete my ID copy (${e.code})`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
}

function card(e) {
  const box = el('article', '', 'box stack');
  const state = e.deleted ? 'Deleted' : isDue(e) ? 'Due now' : `Due ${day(dueAt(e))}`;
  box.append(el('h3', e.to), el('p', `${e.purpose}. Shared ${day(e.date)}. Code ${e.code}`), el('span', state, isDue(e) ? 'due' : 'muted'));
  if (e.deleted) return box;
  const days = el('select');
  days.setAttribute('aria-label', 'Remind me after');
  for (const n of [...new Set([30, 90, 180, 365, e.remind])].sort((a, b) => a - b)) days.add(new Option(`Remind after ${n} days`, n, false, n === e.remind));
  days.onchange = () => update(e.code, { remind: Number(days.value) });
  const row = el('div', '', 'row');
  for (const [label, hi] of [['WhatsApp English', false], ['WhatsApp Hinglish', true]]) {
    row.append(btn(label, () => { window.open(`https://wa.me/?text=${encodeURIComponent(message(e, hi))}`, '_blank', 'noopener'); update(e.code, { asked: Date.now() }); }));
  }
  row.append(btn('Add to calendar', () => calendar(e)), btn('They deleted it', () => update(e.code, { deleted: Date.now() })));
  if (e.seal) {
    const info = el('p', 'Live Seal on this copy.', 'muted');
    const call = async method => {
      const res = await fetch(`/api/seal/${e.seal.id}`, { method, headers: { 'x-owner-key': e.seal.key } }).catch(() => null);
      if (!res?.ok) { info.textContent = 'Could not reach the server.'; return; }
      const s = await res.json();
      info.textContent = `Checked ${s.checks} time(s)${s.last ? ', last on ' + new Date(s.last * 1000).toLocaleString('en-IN') : ''}.${s.cancelled ? ' Cancelled.' : ''}`;
    };
    row.append(btn('See checks', () => call('GET')), btn('Cancel this copy', () => call('DELETE')));
    box.append(info);
  }
  if (e.asked) box.append(el('p', `Asked on ${day(e.asked)}`, 'muted'));
  box.append(days, row);
  return box;
}

function render() {
  const all = load();
  const q = $('find').value.trim().toUpperCase();
  const shown = all.filter(e => e.code.includes(q));
  const due = all.filter(isDue).length;
  const score = all.length ? Math.round(100 * (all.length - due) / all.length) : 0;
  $('score').textContent = all.length ? `${score}/100` : 'No shares yet';
  segbar($('score-bar'), score);
  $('summary').textContent = all.length ? `${summaryText(all)} ${due} ready to follow up.` : 'Make a masked copy in Mask and it appears here.';
  $('list').replaceChildren(...shown.map(card));
  if (q && !shown.length) $('list').append(el('p', 'No share with that code on this device.', 'muted'));
  let at = 0;
  try { at = Number(localStorage.getItem('suraagh-backup')) || 0; } catch {}
  $('nudge').textContent = all.length - at >= 3 ? 'You have 3 or more shares without a backup. Export one now.' : '';
}

const enc = new TextEncoder();
const b64 = u => { let s = ''; for (const n of u) s += String.fromCharCode(n); return btoa(s); };
const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
$('export').onclick = async () => {
  const pass = $('pass').value;
  if (pass.length < 8) return toast('Use at least 8 characters.', 'bad');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), enc.encode(JSON.stringify(load())));
  download('id-trail.suraagh', 'application/json', JSON.stringify({ salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) }));
  try { localStorage.setItem('suraagh-backup', load().length); } catch {}
  render();
};
$('import').onchange = async ev => {
  try {
    const f = JSON.parse(await ev.target.files[0].text());
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(f.iv) }, await key($('pass').value, un(f.salt)), un(f.data));
    const old = load();
    const fresh = JSON.parse(new TextDecoder().decode(plain)).filter(e => !old.some(o => o.code === e.code));
    save([...old, ...fresh].sort((a, b) => b.date - a.date));
    render();
    toast(`Restored ${fresh.length} share(s).`);
  } catch { toast('Wrong passphrase or damaged file.', 'bad'); }
  ev.target.value = '';
};
$('share').onclick = async () => {
  const text = `${summaryText(load())} Check yours: ${location.origin}/trail`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Copied.'); }
  } catch {}
};
$('find').oninput = () => { $('found').textContent = ''; render(); };
function find() {
  const q = $('find').value.trim().toUpperCase().replace(/^(SG-?)?/, '');
  const e = q && load().find(x => x.code === 'SG-' + q);
  if (!e) { $('found').textContent = q ? 'No copy with that code is saved in this browser.' : 'Type a code first.'; return; }
  $('find').value = e.code;
  render();
  $('found').textContent = `This copy was given to ${e.to} on ${day(e.date)} for: ${e.purpose}.`;
}
$('find-btn').onclick = find;
$('find').onkeydown = ev => { if (ev.key === 'Enter') find(); };
render();
