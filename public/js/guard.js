import { initChrome, toast } from './common.js';
initChrome('Family Guard');
const $ = id => document.getElementById(id);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const join = new URLSearchParams(location.hash.slice(1)).get('join');
if (/^[a-f0-9]{64}$/.test(join || '')) $('join').classList.remove('hidden');
$('accept').onclick = () => { localStorage.setItem('guardian', join); history.replaceState(null, '', '/guard'); $('join').classList.add('hidden'); location.href = '/pause'; };
let secret = localStorage.getItem('guard-key');
const ensure = () => { if (!secret) { secret = hex(crypto.getRandomValues(new Uint8Array(16))); localStorage.setItem('guard-key', secret); } };
$('invite').onclick = async () => {
  ensure();
  const circle = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  navigator.clipboard.writeText(`${location.origin}/guard#join=${circle}`).then(() => toast('Copied. Send it to your parent.'), () => toast('Could not copy.', 'bad'));
};
async function load() {
  if (!secret) return;
  const res = await fetch('/api/guard', { headers: { 'x-guard-key': secret }, cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return;
  const { requests } = await res.json();
  if (!requests.length) return;
  $('inbox').replaceChildren(...requests.map(r => Object.assign(document.createElement('a'), { className: 'box', href: '/pause?r=' + r.id, textContent: `${r.answer ? r.answer.toUpperCase() : 'ANSWER NOW'} — ${r.info}` })));
  const waiting = requests.filter(r => !r.answer).length;
  document.title = waiting ? `Suraagh · Family Guard (${waiting})` : 'Suraagh · Family Guard';
}
load();
setInterval(load, 5000);
$('alerts').onclick = async () => {
  const say = t => { $('alert-msg').textContent = t; };
  try {
    if (!('PushManager' in window)) return say('This browser cannot do alerts. On iPhone, add the site to your Home Screen first.');
    if (await Notification.requestPermission() !== 'granted') return say('Alerts are blocked. Allow notifications in your browser settings.');
    ensure();
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    const { key } = await (await fetch('/api/push/key')).json();
    const applicationServerKey = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    const res = await fetch('/api/push/sub', { method: 'POST', headers: { 'x-guard-key': secret }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    say(res.ok ? 'Alerts are on for this phone.' : 'Could not turn on alerts. Try again.');
  } catch { say('Could not turn on alerts on this phone.'); }
};
