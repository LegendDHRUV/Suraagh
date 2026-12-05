// fx.js - the "feel" layer. It only watches the page and adds visual effects.
// It never changes your feature logic (shield.js, scam.js, viewer.js, hygiene.js).
// No innerHTML anywhere (keeps the Phase 7 self-audit at zero matches).

const $ = id => document.getElementById(id);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG_NS = 'http://www.w3.org/2000/svg';

export const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  shield: 'M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6l8-3zM9 12l2 2 4-4',
  alert: 'M12 3l10 18H2L12 3zM12 10v4M12 17.5h.01',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  lock: 'M6 11V8a6 6 0 1 1 12 0v3M5 11h14v10H5zM12 15v2',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  flame: 'M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  offline: 'M2 8.8a15 15 0 0 1 4-2.4M22 8.8A15 15 0 0 0 10 5M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.7-1.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M2 2l20 20',
  key: 'M15 7a4 4 0 1 1-3.9 5H3v3h2v2h3v-2h3.1A4 4 0 0 1 15 7zM16.5 8.5h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  stamp: 'M5 21h14M7 17h10v-3a3 3 0 0 0-3-3h-4a3 3 0 0 0-3 3v3zM12 11V7a2 2 0 1 1 2-2'
};

// Builds an <svg> icon with safe DOM calls (no innerHTML).
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name] || ICONS.shield);
  svg.appendChild(p);
  return svg;
}

// ---------- Toasts ----------
let toastHost = null;
export function toast(message, type = 'ok') {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toasts';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastHost);
  }
  const t = document.createElement('div');
  t.className = 'toast' + (type === 'bad' ? ' bad' : '');
  t.textContent = message;
  toastHost.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 320);
  }, 2400);
}

// Watch an element: run fn once now and again whenever it changes.
function watch(el, fn) {
  if (!el) return;
  new MutationObserver(fn).observe(el, {
    childList: true, characterData: true, subtree: true, attributes: true
  });
}

// ---------- Cards follow your finger / mouse (spotlight) ----------
function spotlight() {
  let raf = 0;
  document.addEventListener('pointermove', e => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  }, { passive: true });
}

// ---------- Copy buttons show a toast ----------
function copyToasts() {
  const ids = ['btn-copy-view', 'btn-copy-manage', 'btn-copy-pass'];
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button');
    if (b && ids.includes(b.id)) toast('Copied to clipboard');
  });
}

// ---------- Number count-up on the home page ----------
function countUp() {
  const els = document.querySelectorAll('[data-count]');
  if (!els.length) return;
  const run = el => {
    const end = Number(el.dataset.count) || 0;
    if (reduceMotion) { el.textContent = String(end); return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / 1200);
      el.textContent = String(Math.round(end * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver(items => {
    for (const it of items) if (it.isIntersecting) { run(it.target); io.unobserve(it.target); }
  }, { threshold: 0.4 });
  els.forEach(el => io.observe(el));
}

// ---------- ID Shield page ----------
function enhanceShield() {
  const editor = $('editor-area');
  if (!editor) return;

  // Drag-and-drop highlight + file name
  const dz = document.querySelector('.dropzone');
  const input = $('file-input');
  const nameEl = document.querySelector('.dz-name');
  if (dz && input) {
    ['dragenter', 'dragover'].forEach(ev => input.addEventListener(ev, () => dz.classList.add('drag')));
    ['dragleave', 'drop'].forEach(ev => input.addEventListener(ev, () => dz.classList.remove('drag')));
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      dz.classList.toggle('has-file', Boolean(f));
      if (nameEl) nameEl.textContent = f ? `${f.name} (${Math.round(f.size / 1024)} KB)` : '';
    });
  }

  // 4-step progress bar
  const steps = [...document.querySelectorAll('#steps .step')];
  const status = $('box-status');
  const exportInfo = $('export-info');
  const linkRes = $('link-result');
  const wmToggle = $('wm-toggle');
  function paint() {
    const s1 = !editor.classList.contains('hidden');
    const s2 = s1 && /^\d+ redaction box/.test(status.textContent.trim());
    const s3 = s2 && wmToggle.checked;
    const s4 = (exportInfo.textContent.trim() !== '') || (linkRes && !linkRes.classList.contains('hidden'));
    const done = [s1, s2, s3, s4];
    const active = done.indexOf(false);
    steps.forEach((el, i) => {
      el.classList.toggle('done', done[i]);
      el.classList.toggle('active', i === active);
    });
  }
  if (steps.length) {
    [editor, status, exportInfo, linkRes].forEach(el => watch(el, paint));
    wmToggle.addEventListener('change', paint);
    paint();
  }

  // "Sealed" animation when an encrypted link is created
  const panel = $('link-panel');
  let wasHidden = true;
  watch(linkRes, () => {
    const hiddenNow = linkRes.classList.contains('hidden');
    if (wasHidden && !hiddenNow && panel) {
      const fx = document.createElement('div');
      fx.className = 'seal-fx';
      const b = document.createElement('b');
      b.textContent = 'Sealed with AES-256';
      fx.append(icon('lock'), b);
      panel.appendChild(fx);
      setTimeout(() => fx.remove(), 2200);
      toast('Link sealed. The key stays after the # in the link.');
    }
    wasHidden = hiddenNow;
  });
}

// ---------- Scam Guard page ----------
function enhanceScam() {
  const res = $('scam-result');
  if (!res) return;
  const scoreEl = $('res-score');
  const badge = $('res-badge');

  const level = () =>
    badge.classList.contains('pill-bad') ? 'high' :
    badge.classList.contains('pill-warn') ? 'suspicious' : 'low';
  const sync = () => {
    const lvl = level();
    const n = String(Number(scoreEl.textContent) || 0);
    if (res.dataset.level !== lvl) res.dataset.level = lvl;
    if (res.style.getPropertyValue('--score') !== n) res.style.setProperty('--score', n);
  };
  watch(scoreEl, sync);
  watch(badge, sync);

  // Animate the ring from 0 each time the result appears
  let wasHidden = true;
  watch(res, () => {
    const hiddenNow = res.classList.contains('hidden');
    if (wasHidden && !hiddenNow) {
      const target = Number(scoreEl.textContent) || 0;
      res.style.setProperty('--score', '0');
      requestAnimationFrame(() => requestAnimationFrame(() => res.style.setProperty('--score', String(target))));
    }
    wasHidden = hiddenNow;
  });

  // Scanning beam while checking
  const wrap = document.querySelector('.scan-wrap');
  const btn = $('btn-check');
  if (wrap && btn) {
    btn.addEventListener('click', () => {
      if (!$('scam-input').value.trim()) return;
      wrap.classList.remove('scanning');
      void wrap.offsetWidth;
      wrap.classList.add('scanning');
      setTimeout(() => wrap.classList.remove('scanning'), 1000);
    });
  }

  // One-tap example messages
  document.querySelectorAll('[data-sample]').forEach(chip => {
    chip.addEventListener('click', () => {
      const input = $('scam-input');
      input.value = chip.dataset.sample;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    });
  });
}

// ---------- Recipient viewer page ----------
function enhanceViewer() {
  const doc = $('doc-card');
  const msg = $('v-msg');
  if (!doc || !msg) return;
  let burned = false;
  const check = () => {
    if (doc.classList.contains('hidden')) return;
    // Only add the class once. Re-adding a class that is already there still
    // counts as a "change" and would make this observer call itself forever.
    if (!doc.classList.contains('unveil')) doc.classList.add('unveil');
    if (!burned && /permanently deleted/i.test(msg.textContent)) {
      burned = true;
      embers(doc);
    }
  };
  watch(doc, check);
  watch(msg, check);
}

// Small burst of ember particles (the "this link is gone now" moment)
function embers(host) {
  if (reduceMotion) return;
  const c = document.createElement('canvas');
  c.className = 'embers';
  const w = c.width = host.clientWidth;
  const h = c.height = host.clientHeight;
  host.appendChild(c);
  const g = c.getContext('2d');
  const colors = ['#C6FF3D', '#FFB020', '#FF4D6D', '#22D3EE'];
  const rnd = new Uint32Array(120);
  crypto.getRandomValues(rnd);
  const ps = Array.from(rnd, (n, i) => ({
    x: (n % 1000) / 1000 * w,
    y: h * (0.75 + ((n >> 10) % 100) / 400),
    vx: ((n >> 4) % 100 - 50) / 90,
    vy: -(1 + ((n >> 8) % 100) / 40),
    r: 1 + (n % 3),
    c: colors[i % colors.length]
  }));
  const t0 = performance.now();
  const frame = now => {
    const k = (now - t0) / 2600;
    g.clearRect(0, 0, w, h);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.vy *= 0.995;
      g.globalAlpha = Math.max(0, 1 - k);
      g.fillStyle = p.c;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    }
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

// ---------- Hygiene page ----------
function enhanceHygiene() {
  const prog = $('checklist-progress');
  if (!prog) return;
  const meter = document.createElement('div');
  meter.className = 'meter';
  const fill = document.createElement('i');
  meter.appendChild(fill);
  prog.after(meter);
  const sync = () => {
    const m = prog.textContent.match(/(\d+) of (\d+)/);
    if (m) fill.style.width = Math.round((Number(m[1]) / Number(m[2])) * 100) + '%';
  };
  watch(prog, sync);
  sync();
}

export function initFx() {
  document.querySelectorAll('[data-icon]').forEach(el => {
    if (!el.firstChild) el.appendChild(icon(el.dataset.icon));
  });
  spotlight();
  copyToasts();
  countUp();
  enhanceShield();
  enhanceScam();
  enhanceViewer();
  enhanceHygiene();
}
