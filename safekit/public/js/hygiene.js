import { initChrome } from './common.js';
import { WORDS } from './wordlist.js';
 
initChrome('Digital Hygiene');
 
export function generatePassphrase(count = 5, sep = '-') {
  const limit = Math.floor(0x100000000 / WORDS.length) * WORDS.length;
  const picked = [];
  while (picked.length < count) {
    const r = crypto.getRandomValues(new Uint32Array(1))[0];
    if (r >= limit) continue;
    picked.push(WORDS[r % WORDS.length]);
  }
  const num = crypto.getRandomValues(new Uint8Array(1))[0] % 100;
  return `${picked.join(sep)}${sep}${String(num).padStart(2, '0')}`;
}
 
// k-Anonymity check: only first 5 chars of SHA-1 leave the browser
export async function checkPwnedPassword(password) {
  const hashBuf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
  const sha1 = [...new Uint8Array(hashBuf)]
    .map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
    headers: { 'Add-Padding': 'true' }
  });
  if (!res.ok) throw new Error('Breach API unreachable');
  const lines = (await res.text()).split('\n');
  const match = lines.find(l => l.startsWith(suffix));
  return match ? parseInt(match.split(':')[1], 10) : 0;
}
 
const outPass = document.getElementById('out-pass');
const lenSel = document.getElementById('pass-len');
const renderPass = () => { outPass.value = generatePassphrase(Number(lenSel.value)); };
document.getElementById('btn-gen').addEventListener('click', renderPass);
document.getElementById('btn-copy-pass').addEventListener('click', () => {
  navigator.clipboard.writeText(outPass.value);
});
renderPass();
 
document.getElementById('btn-breach').addEventListener('click', async () => {
  const pw = document.getElementById('breach-input').value;
  const out = document.getElementById('breach-out');
  if (!pw) return;
  out.textContent = 'Checking 5-character hash prefix...';
  try {
    const count = await checkPwnedPassword(pw);
    out.textContent = count > 0
      ? `Warning: Found ${count.toLocaleString()} times in public data breaches. Do not use this password.`
      : 'Not found in known public password breaches. Still use a unique password per account.';
  } catch {
    out.textContent = 'Could not reach HaveIBeenPwned range API right now.';
  }
});
 
const CHECKLIST = [
  ['upi_lock', 'UPI: Enabled screen lock / biometric lock on payment apps'],
  ['upi_alerts', 'UPI: SMS & bank transaction alerts active'],
  ['upi_pin', 'UPI: Know never to enter UPI PIN or scan QR to receive money'],
  ['wa_2fa', 'WhatsApp: Two-step verification PIN enabled'],
  ['wa_groups', 'WhatsApp: "Who can add me to groups" set to My Contacts'],
  ['wa_dp', 'WhatsApp: Profile photo hidden from unknown numbers'],
  ['google_2fa', 'Google: 2-Step Verification turned on with authenticator / passkey'],
  ['google_rec', 'Google: Recovery phone number and backup email verified'],
  ['sim_pin', 'Phone/SIM: SIM lock PIN enabled and OS updates installed'],
  ['docs_mask', 'Documents: Always mask digits & watermark copies before sharing']
];
 
const listHost = document.getElementById('checklist-items');
const progressEl = document.getElementById('checklist-progress');
const STORAGE_KEY = 'hygiene_checks_v1';
const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
 
function renderChecklist() {
  listHost.replaceChildren();
  let done = 0;
  for (const [key, label] of CHECKLIST) {
    if (saved[key]) done++;
    const row = document.createElement('label');
    row.className = 'row';
    row.style.fontWeight = '400';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(saved[key]);
    cb.addEventListener('change', () => {
      saved[key] = cb.checked;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      renderChecklist();
    });
    const span = document.createElement('span');
    span.textContent = label;
    row.append(cb, span);
    listHost.appendChild(row);
  }
  progressEl.textContent = `Completed ${done} of ${CHECKLIST.length} safety checks (saved only on this device).`;
}
renderChecklist();
