import { initChrome, toast } from './common.js';
initChrome('Golden Hour');
const $ = id => document.getElementById(id);
const el = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
const FIELDS = ['name', 'bank', 'amount', 'when', 'utr', 'story', 'ack', 'ticket'];
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async data => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const b64 = buf => { let s = ''; for (const n of new Uint8Array(buf)) s += String.fromCharCode(n); return btoa(s); };
const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let files = [], start = 0, drill = false;

const db = new Promise((ok, no) => { const r = indexedDB.open('suraagh-golden', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = no; });
const store = async (mode, fn) => { const d = await db; return new Promise((ok, no) => { const r = fn(d.transaction('s', mode).objectStore('s')); r.onsuccess = () => ok(r.result); r.onerror = no; }); };
const data = () => Object.fromEntries(FIELDS.map(k => [k, $(k).value.trim()]));
const save = () => { if (!drill) store('readwrite', s => s.put({ ...data(), files, start }, 'case')).catch(() => toast('Could not save on this device.', 'bad')); };

function deadline(when) {
  if (!when) return 'Enter the payment date to see your reporting deadline.';
  const paid = new Date(when);
  const newRules = paid >= new Date('2027-01-01T00:00');
  const end = new Date(paid);
  if (newRules) end.setDate(end.getDate() + 5);
  else for (let n = 0; n < 3;) { end.setDate(end.getDate() + 1); if (end.getDay() !== 0) n++; }
  const late = new Date().setHours(0, 0, 0, 0) > new Date(end).setHours(0, 0, 0, 0);
  const rule = newRules ? 'RBI rules from 1 Jan 2027: 5 calendar days' : 'RBI 2017 rules: 3 working days (check bank holidays)';
  const extra = newRules && Number($('amount').value) <= 50000 ? ' Losses up to ₹50,000 may qualify for part compensation if reported to the bank and 1930 within 5 days.' : '';
  return `${rule}, around ${end.toLocaleDateString('en-IN')}. ${late ? 'This looks past. Report anyway, today.' : 'Report now, do not wait.'} Protection depends on how the fraud happened.${extra}`;
}

function clues(text) {
  const grab = re => [...new Set(text.match(re) || [])];
  return [
    ['Link', grab(/https?:\/\/[^\s]*[^\s.,)]|www\.[^\s]*[^\s.,)]/gi)],
    ['UPI ID', grab(/\b[\w.-]{2,}@[a-z]{2,}\b(?!\.\w)/gi)],
    ['Phone', grab(/(?<!\d)(?:\+91[- ]?)?[6-9]\d{9}(?!\d)/g)]
  ].flatMap(([type, list]) => list.map(value => ({ type, value })));
}

function drafts(d) {
  const v = k => d[k] || `[${k}]`;
  const when = d.when ? new Date(d.when).toLocaleString('en-IN') : '[date and time]';
  const facts = `Amount: Rs ${v('amount')}\nDate and time: ${when}\nTransaction ID / UTR: ${v('utr')}\nBank: ${v('bank')}`;
  const found = clues(d.story).map(c => `${c.type}: ${c.value}`).join('\n') || 'None found';
  return [
    ['Say this on the 1930 call', `I have lost money to a fraud and want the money held.\n${facts}`],
    ['Cybercrime portal complaint', `${v('story')}\n\n${facts}\n\nDetails of the other side:\n${found}`],
    ['Letter to your bank', `To the Branch Manager / Fraud Cell, ${v('bank')}\n\nI am reporting a fraudulent electronic transaction.\n${facts}\n1930 / portal number: ${d.ack || 'to follow'}\n\nWhat happened: ${v('story')}\n\nPlease try to stop or recall the money, block further misuse, register my complaint with a reference number, and review it under the RBI customer protection directions that apply to this date.\n\n${v('name')}`]
  ];
}

function show() {
  const d = data();
  $('deadline').textContent = deadline(d.when);
  $('clues').replaceChildren(...clues(d.story).map(c => Object.assign(el('span', `${c.type}: ${c.value}`), { className: 'chip' })));
  $('vault').replaceChildren(...files.map(f => el('li', `${f.name}, fingerprint ${f.sha256.slice(0, 16)}…`)));
  $('drafts').replaceChildren(...drafts(d).map(([title, text]) => {
    const box = el('details');
    const copy = Object.assign(el('button', 'Copy'), { type: 'button', className: 'btn btn-sm' });
    copy.onclick = () => navigator.clipboard.writeText(text).then(() => toast('Copied.'));
    box.append(el('summary', title), Object.assign(el('pre', text), { className: 'draft' }), copy);
    return box;
  }));
}
function tick() {
  if (!start) return;
  const left = Math.max(0, 3600 - Math.floor((Date.now() - start) / 1000));
  $('clock').textContent = left ? `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` : 'Keep going. Report now.';
}
setInterval(tick, 1000);

FIELDS.forEach(k => $(k).addEventListener('input', () => { show(); save(); }));
$('start').onclick = () => { if (drill) return location.reload(); start ||= Date.now(); tick(); save(); $('name').focus(); };
$('drill').onclick = () => {
  drill = true; files = []; start = Date.now();
  Object.assign($('name'), { value: 'Practice Student' });
  $('bank').value = 'Demo Bank'; $('amount').value = 4999; $('utr').value = 'DEMO123456';
  $('when').value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000 - 3600000).toISOString().slice(0, 16);
  $('ack').value = $('ticket').value = '';
  $('story').value = 'A caller said my KYC expired and sent http://demo-kyc.example. I paid demo.pay@upi. Caller number 9000000000.';
  show(); tick(); toast('Practice mode. Nothing is saved or sent. Find the clues.');
};
$('files').onchange = async ev => {
  for (const f of ev.target.files) {
    if (f.size > 8e6) { toast(`${f.name} is over 8 MB.`, 'bad'); continue; }
    const buf = await f.arrayBuffer();
    files.push({ name: f.name, type: f.type, added: new Date().toISOString(), sha256: await sha(buf), data: b64(buf) });
  }
  ev.target.value = ''; show(); save();
};

async function chain(record, list) {
  let head = await sha(JSON.stringify(record));
  for (const f of list) head = await sha(head + f.sha256 + f.name + f.added);
  return head;
}
function download(name, type, text) {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
$('seal').onclick = async () => {
  if (drill) return void ($('status').textContent = 'Drill complete: you have a deadline, clues and three drafts. Real cases are signed here.');
  const record = data();
  const head = await chain(record, files);
  const pair = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify']);
  const signature = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, enc.encode(head)));
  const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
  download('suraagh-case.json', 'application/json', JSON.stringify({ record, files, head, signature, publicKey }));
  const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  download('suraagh-report.html', 'text/html', `<meta charset="utf-8"><body style="font-family:sans-serif;max-width:700px;margin:auto"><h1>Fraud case report</h1>${drafts(record).map(([t, x]) => `<h2>${esc(t)}</h2><pre style="white-space:pre-wrap">${esc(x)}</pre>`).join('')}<h2>Evidence</h2>${files.map(f => `<p>${esc(f.name)}<br>SHA-256 ${f.sha256}</p>${/^image\/(png|jpe?g|webp)$/.test(f.type) ? `<img style="max-width:100%" src="data:${f.type};base64,${f.data}">` : ''}`).join('')}<p>Case fingerprint ${head}</p></body>`);
  const res = await fetch(`/api/anchor/${head}`, { method: 'POST' }).catch(() => null);
  $('status').textContent = res?.ok ? 'Signed, downloaded and time recorded.' : 'Signed and downloaded. The time could not be recorded; try again when online.';
};
$('verify').onchange = async ev => {
  const out = $('result');
  try {
    const c = JSON.parse(await ev.target.files[0].text());
    for (const f of c.files) if (await sha(un(f.data)) !== f.sha256) throw new Error();
    const key = await crypto.subtle.importKey('jwk', c.publicKey, ALG, false, ['verify']);
    const ok = await chain(c.record, c.files) === c.head && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, un(c.signature), enc.encode(c.head));
    if (!ok) throw new Error();
    const res = await fetch(`/api/anchor/${c.head}`, { cache: 'no-store' }).catch(() => null);
    const at = res?.ok ? (await res.json()).at : null;
    out.textContent = at ? `✓ Matches the fingerprint recorded on ${new Date(at * 1000).toLocaleString('en-IN')}.` : 'The file is consistent, but no time record was found, so it could have been re-signed.';
  } catch { out.textContent = '✕ This file was changed or is not a case file.'; }
  ev.target.value = '';
};
$('wipe').onclick = async () => { await store('readwrite', s => s.delete('case')); location.reload(); };

const old = await store('readonly', s => s.get('case')).catch(() => null);
if (old) { FIELDS.forEach(k => { $(k).value = old[k] || ''; }); files = old.files || []; start = old.start || 0; }
show(); tick();
