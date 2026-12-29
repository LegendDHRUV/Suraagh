import { initChrome } from './common.js';
initChrome('Account');
const $ = id => document.getElementById(id);
const who = localStorage.getItem('account');
if (who) { $('out').classList.add('hidden'); $('in').classList.remove('hidden'); $('who').textContent = 'Signed in as ' + who; }
const say = t => { $('msg').textContent = t; $('msg').scrollIntoView({ block: 'center' }); };
async function stretch(email, password) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('suraagh:' + email), iterations: 600000 }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function auth(action) {
  const email = $('email').value.trim().toLowerCase(), pw = $('pw').value;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return say('Enter a valid email address.');
  if (pw.length < 8) return say('Your password needs 8 or more characters.');
  const buttons = [$('login'), $('signup')];
  buttons.forEach(b => { b.disabled = true; });
  say('Please wait…');
  try {
    const res = await fetch('/api/auth/' + action, { method: 'POST', body: JSON.stringify({ email, password: await stretch(email, pw), news: $('news').checked }) });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.session) return say(d?.error || `Server error (${res.status}). Please try again.`);
    localStorage.setItem('account', d.email);
    localStorage.setItem('session', d.session);
    localStorage.setItem('guard-key', d.guard);
    location.href = '/guard';
  } catch {
    say('Could not connect. Check your internet and browser storage settings.');
  } finally {
    buttons.forEach(b => { b.disabled = false; });
  }
}
$('login').onclick = () => auth('login');
$('signup').onclick = () => auth('signup');
$('pw').addEventListener('keydown', e => { if (e.key === 'Enter') auth('login'); });
$('logout').onclick = async () => {
  await fetch('/api/auth/logout', { method: 'POST', headers: { 'x-session': localStorage.getItem('session') || '' } }).catch(() => {});
  ['account', 'session', 'guard-key'].forEach(k => localStorage.removeItem(k));
  location.reload();
};
