import { icon, initFx, toast } from './fx.js';

export const APP_CONFIG = {
  name: 'Suraagh',
  tagline: 'Find the clue before the scam finds you.',
  contactEmail: 'hellosuraagh@gmail.com',
  repoUrl: '',
  turnstileSiteKey: '0x4AAAAAAGd4dhW34_DKm9uN'
};

export { toast };

const rawFetch = window.fetch.bind(window);
window.fetch = (u, o = {}) => {
  if (typeof u === 'string' && /^\/api\/(unshorten|domain-check|explain)/.test(u) && !o.signal && AbortSignal.timeout)
    o = { ...o, signal: AbortSignal.timeout(u.includes('explain') ? 12000 : 8000) };
  return rawFetch(u, o);
};
const THEME_KEY = 'theme';

function savedTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

function applyTheme(mode) {
  document.documentElement.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'light' ? '#CFC8C3' : '#0D0E11');
}

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') ||
    'dark';
}

function cleanPath(p) {
  if (!p || p === '/index.html') return '/';
  return p.replace(/\.html$/, '') || '/';
}

const NAV_ITEMS = [
  ['/golden', 'SOS', 'alert'],
  ['/daily', 'Daily', 'flame'],
  ['/xray', 'X-Ray', 'radar'],
  ['/shield', 'Mask', 'shield'],
  ['/trail', 'Trail', 'link'],
  ['/hygiene', 'Lock', 'key']
];

export function initChrome(pageTitle) {
  const saved = savedTheme();
  if (saved === 'light' || saved === 'dark') applyTheme(saved);

  const tabNames = { 'X-Ray': 'Inspect', 'Mask': 'Protect', 'Suraagh Daily Case': 'Daily Case', 'Protected Document': 'Protected Link', 'View Protected Link': 'Protected Link', 'Check a Live Seal': 'Live Seal' };
  document.title = pageTitle && pageTitle !== 'Home'
    ? `${APP_CONFIG.name} · ${tabNames[pageTitle] || pageTitle}`
    : APP_CONFIG.name;

  document.querySelectorAll('[data-app-name]').forEach(el => { el.textContent = APP_CONFIG.name; });
  document.querySelectorAll('[data-app-tagline]').forEach(el => { el.textContent = APP_CONFIG.tagline; });
  document.querySelectorAll('[data-contact-email]').forEach(el => {
    el.textContent = APP_CONFIG.contactEmail;
    if (el.tagName === 'A') el.href = `mailto:${APP_CONFIG.contactEmail}`;
  });
  document.querySelectorAll('[data-repo-url]').forEach(el => {
    if (el.tagName === 'A') el.href = APP_CONFIG.repoUrl;
  });

  const path = cleanPath(location.pathname);

  const headerHost = document.getElementById('site-header');
  if (headerHost) {
    headerHost.className = 'topbar';
    const inner = document.createElement('div');
    inner.className = 'topbar-inner';

    const brand = document.createElement('a');
    brand.className = 'brand-link';
    brand.href = '/';
    const img = document.createElement('img');
    img.src = '/icons/mark.svg';
    img.alt = '';
    const span = document.createElement('span');
    span.textContent = 'uraagh';
    brand.setAttribute('aria-label', APP_CONFIG.name);
    brand.append(img, span);

    const nav = document.createElement('nav');
    nav.className = 'nav-links';
    nav.setAttribute('aria-label', 'Main navigation');
    for (const [href, label] of NAV_ITEMS) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      a.title = { '/golden': 'Golden Hour', '/daily': 'Daily game', '/xray': 'X-Ray', '/shield': 'Mask', '/trail': 'ID Trail', '/hygiene': 'Lock' }[href];
      if (path === cleanPath(href)) a.classList.add('active');
      nav.appendChild(a);
    }

    const right = document.createElement('div');
    right.className = 'head-right';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'icon-btn';
    toggle.setAttribute('aria-label', 'Switch light or dark theme');
    const paintToggle = () => toggle.replaceChildren(icon(currentTheme() === 'light' ? 'moon' : 'sun'));
    paintToggle();
    toggle.addEventListener('click', () => {
      const next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      paintToggle();
    });
    const sos = Object.assign(document.createElement('a'), { href: 'tel:1930', className: 'sos-pill', textContent: '1930' });
    sos.setAttribute('aria-label', 'Call cyber crime helpline 1930');
    let who = null;
    try { who = localStorage.getItem('account'); } catch {}
    const acct = Object.assign(document.createElement('a'), { href: '/account', className: 'acct-btn', textContent: who ? 'My account' : 'Sign in / Sign up' });
    right.append(nav, sos, acct, toggle);

    inner.append(brand, right);
    headerHost.replaceChildren(inner);
  }

  if (!document.querySelector('.tabbar')) {
    const bar = document.createElement('nav');
    bar.className = 'tabbar';
    bar.setAttribute('aria-label', 'Quick navigation');
    // Phones get five buttons; the rest open from More.
    const items = [['/', 'Home', 'home'], ['/pause', 'Ask', 'shield'], ['/golden', 'SOS', 'alert'], ['/xray', 'X-Ray', 'radar']];
    for (const [href, label, ic] of items) {
      const a = document.createElement('a');
      a.href = href;
      if (path === cleanPath(href)) a.classList.add('active');
      const t = document.createElement('span');
      t.textContent = label;
      a.append(icon(ic), t);
      bar.appendChild(a);
    }
    const sheet = document.createElement('nav');
    sheet.className = 'more-sheet hidden';
    sheet.setAttribute('aria-label', 'More tools');
    for (const [href, label] of [['/apk', 'APK Check'], ['/guard', 'Family Guard'], ['/daily', 'Daily Case'], ['/shield', 'Mask an ID'], ['/trail', 'ID Trail'], ['/hygiene', 'Password Lock'], ['/account', 'My account']]) {
      sheet.appendChild(Object.assign(document.createElement('a'), { href, textContent: label }));
    }
    const more = document.createElement('button');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.append(icon('key'), Object.assign(document.createElement('span'), { textContent: 'More' }));
    more.onclick = () => more.setAttribute('aria-expanded', String(!sheet.classList.toggle('hidden')));
    bar.appendChild(more);
    document.body.append(sheet, bar);
  }

  const footerHost = document.getElementById('site-footer');
  if (footerHost) {
    footerHost.className = 'footer';
    const links = document.createElement('div');
    links.className = 'footer-links';
    const fItems = [
      ['/app', 'Install app'],
      ['/beam', 'Beam'],
      ['/how-it-works', 'How it works'],
      ['/privacy', 'Privacy'],
      ['/terms', 'Terms'],
      ['/security', 'Security'],
      ['/how-it-works#limits', 'What we cannot do'],
      ['/apk', 'APK Check'],
      ['/pause', 'Pause'],
      ['/guard', 'Family Guard'],
      ['/account', 'Account'],
      ['/brochure.pdf', 'Brochure'],
      [`mailto:${APP_CONFIG.contactEmail}`, `Contact: ${APP_CONFIG.contactEmail}`]
    ];
    for (const [href, label] of fItems) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
      links.appendChild(a);
    }
    const note = document.createElement('p');
    note.textContent = 'Version 20. Informational safety tools only — not legal or financial advice. Sensitive processing happens locally in your browser.';
    footerHost.replaceChildren(links, note);
  }

  import('./ledger.js').then(({ load, isDue }) => {
    const n = load().filter(isDue).length;
    if (n) document.querySelectorAll('a[href="/trail"]').forEach(a => { a.dataset.due = n; });
  });

  navigator.sendBeacon?.('/api/t', JSON.stringify({ e: 'view', p: path }));

  initFx();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

export function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// Fetch the next page as soon as a finger or pointer reaches its link.
const warmed = new Set();
for (const type of ['pointerover', 'touchstart']) {
  document.addEventListener(type, e => {
    const a = e.target.closest?.('a[href^="/"]');
    if (!a || warmed.has(a.pathname) || a.pathname.includes('.')) return;
    warmed.add(a.pathname);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: a.pathname }));
  }, { passive: true });
}
