import { initChrome } from './common.js';
import { analyze } from './scam-rules.js';
import { extractUrls } from './scrub.js';
import { CASES } from './daily-data.js';

import { segbar } from './segbar.js';

initChrome('Home');

const opener = document.getElementById('opener');
if (opener) {
  let seen = false;
  try { seen = sessionStorage.getItem('opened'); sessionStorage.setItem('opened', '1'); } catch {}
  if (seen) opener.remove();
  else {
    opener.addEventListener('click', () => opener.remove());
    setTimeout(() => opener.remove(), 3200);
  }
}

const scanner = document.getElementById('scanner');
if (scanner) {
  const msg = document.getElementById('msg');
  const bar = document.getElementById('bar');
  const out = document.getElementById('out');
  msg.addEventListener('input', () => { segbar(bar, 0); out.replaceChildren(); });
  document.getElementById('scan').addEventListener('click', () => {
    const text = msg.value.trim();
    if (!text) { out.textContent = 'Paste a message first.'; return; }
    const res = analyze(text, extractUrls(text));
    bump();
    navigator.sendBeacon('/api/t', JSON.stringify({ e: 'scan', p: '/', d: res.level }));
    scanner.classList.remove('run');
    void scanner.offsetWidth;
    scanner.classList.add('run');
    segbar(bar, res.score);
    bar.style.color = `var(--${res.level === 'high' ? 'bad' : res.level === 'suspicious' ? 'warn' : 'muted'})`;
    const title = document.createElement('b');
    title.textContent = res.level === 'high' ? 'High risk. Do not pay or click.'
      : res.level === 'suspicious' ? 'Suspicious. Verify before acting.'
      : 'No strong warning signs found. That does not prove it is safe.';
    const why = res.reasons.map(r => {
      const row = document.createElement('div');
      row.className = 'tag';
      for (const t of [r.label, `+${r.weight}`]) {
        const s = document.createElement('span');
        s.textContent = t;
        row.appendChild(s);
      }
      return row;
    });
    const verdict = document.createElement('div');
    verdict.className = 'verdict';
    const score = document.createElement('strong');
    score.textContent = `${res.score}/100`;
    const stamp = Object.assign(document.createElement('em'), { className: 'stamp', textContent: res.level === 'high' ? 'SCAM SIGNS' : res.level === 'suspicious' ? 'VERIFY FIRST' : 'NO STRONG SIGNS' });
    verdict.append(score, title, stamp);
    const next = document.createElement('p');
    next.textContent = res.level === 'low' ? 'Next: confirm with the sender using a number you already trust.' : 'Next: do not reply or pay. Block the sender. If money is gone, call 1930.';
    const ask = Object.assign(document.createElement('a'), { className: 'btn btn-secondary', href: '/pause', textContent: 'Ask someone before paying' });
    const share = Object.assign(document.createElement('a'), { className: 'btn btn-secondary', target: '_blank', rel: 'noopener', textContent: 'Warn others on WhatsApp' });
    share.href = 'https://wa.me/?text=' + encodeURIComponent(`Suraagh scored a message ${res.score}/100 for scam signs. Check yours: ${location.origin}`);
    const flag = Object.assign(document.createElement('a'), { href: 'mailto:hellosuraagh@gmail.com?subject=Wrong%20scan%20result&body=' + encodeURIComponent('Remove personal details, then send.\n\n' + text.slice(0, 500)), textContent: 'Wrong result? Tell us' });
    out.replaceChildren(verdict, ...why, next, ask, share, flag);
  });
}

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function bump() {
  const n = (read('suraagh-scans') || 0) + 1;
  try { localStorage.setItem('suraagh-scans', JSON.stringify(n)); } catch {}
  $('my-scans').textContent = n;
}
$('my-scans').textContent = read('suraagh-scans') || 0;
$('my-streak').textContent = read('suraagh-daily')?.streak || 0;

const warning = `${$('warning').textContent} ${location.origin}`;
$('wa').href = `https://wa.me/?text=${encodeURIComponent(warning)}`;
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(warning); $('copy').textContent = 'Copied'; } catch {}
});

document.documentElement.classList.add('snapping');

const lines = ['> scan "KYC expires today. Pay Rs 10"', '[!] account-block threat', '[!] artificial urgency', '> verdict: do not pay'].join('\n');
function type() {
  if (still) { $('term').textContent = lines; return; }
  let i = 0;
  const t = setInterval(() => {
    $('term').textContent = lines.slice(0, ++i);
    if (i >= lines.length) clearInterval(t);
  }, 30);
}

function scramble(el) {
  const final = el.textContent;
  el.setAttribute('aria-label', final);
  let step = 0;
  const t = setInterval(() => {
    el.textContent = [...final].map((c, i) => c === ' ' || i < step ? c : 'x#/01<>_'[Math.floor(Math.random() * 8)]).join('');
    if (step++ >= final.length) clearInterval(t);
  }, 35);
}

const seen = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target);
  if (e.target.id === 'term') return type();
  e.target.classList.add('in');
}), { threshold: 0.2 });
seen.observe($('term'));

if (!still) {
  setTimeout(() => scramble($('scramble')), $('opener') ? 2900 : 100);
  document.querySelectorAll('.box').forEach(el => { el.classList.add('rise'); seen.observe(el); });
  if (matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('.mag, #scan').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.18}px ${(e.clientY - r.top - r.height / 2) * 0.3}px`;
      });
      el.addEventListener('pointerleave', () => { el.style.translate = ''; });
    });
  }
}

const story = $('story');
const clues = story.querySelectorAll('mark, li');
function trail() {
  const r = story.getBoundingClientRect();
  const done = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
  const step = still ? 4 : Math.min(4, Math.floor(done * 5));
  clues.forEach((el, i) => el.classList.toggle('on', i % 4 < step));
}
addEventListener('scroll', trail, { passive: true });
trail();

function run(ms, step) {
  if (still) return step(1);
  const start = performance.now();
  const frame = now => {
    const p = Math.min(1, (now - start) / ms);
    step(1 - (1 - p) ** 3);
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function fillFlow() {
  const text = $('msg').value;
  const { score } = analyze(text, extractUrls(text));
  segbar($('flow').querySelector('.track'), score);
  run(2200, p => {
    $('flow').querySelector('.pct').textContent = `${Math.round(p * score)}%`;
    $('flow').querySelectorAll('.stages li').forEach((li, i) => li.classList.toggle('on', p >= (i + 1) / 4));
  });
}

function fillNumbers() {
  const nums = [...$('numbers').querySelectorAll('li b')];
  const targets = nums.map(b => Number(b.textContent) || 0);
  run(1800, p => nums.forEach((b, i) => { b.textContent = Math.round(targets[i] * p); }));
  $('numbers').querySelector('.receipt').classList.add('in');
}

const fill = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  fill.unobserve(e.target);
  if (e.target.id === 'flow') fillFlow();
  else fillNumbers();
}), { threshold: 0.35 });
fill.observe($('flow'));
fill.observe($('numbers'));

document.querySelectorAll('.samples [data-s]').forEach(b => b.addEventListener('click', () => {
  $('msg').value = b.dataset.s;
  $('scan').click();
}));
$('paste').addEventListener('click', async () => {
  try {
    $('msg').value = await navigator.clipboard.readText();
    $('scan').click();
  } catch { $('msg').focus(); }
});

const [warmText, warmScam] = CASES[(Math.floor(Date.now() / 86400000) * 3 + 105) % CASES.length];
$('warm-text').textContent = warmText;
$('warm-row').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  const right = (b.dataset.g === '1') === warmScam;
  const p = document.createElement('p');
  p.textContent = `${right ? 'Correct.' : 'Not this time.'} ${warmScam ? 'It is a scam.' : 'It looks genuine.'}`;
  const a = document.createElement('a');
  a.className = 'btn';
  a.href = '/daily';
  a.textContent = 'Play today’s 3 cases';
  $('warm-row').replaceChildren(p, a);
}));

let installEvent;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
  $('install').classList.remove('hidden');
});
$('install').addEventListener('click', async () => {
  await installEvent?.prompt();
  $('install').classList.add('hidden');
});

$('sub-go').addEventListener('click', async () => {
  const res = await fetch('/api/subscribe', { method: 'POST', body: JSON.stringify({ email: $('sub-email').value, consent: $('sub-ok').checked }) }).catch(() => null);
  $('sub-msg').textContent = res?.ok ? 'Done. You are on the list.' : 'Enter a valid email and tick the box, or try again later.';
});

try { if (localStorage.getItem('guardian')) $('ask-big').classList.add('linked'); } catch {}
