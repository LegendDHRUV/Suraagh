import { icon, initFx, toast } from './fx.js';

// Central config: update these four fields in Phase 9 when you finalize branding.
export const APP_CONFIG = {
  name: 'AppShield',
  tagline: 'Cover digits, stamp a purpose, share expiring links, and spot scams.',
  contactEmail: 'security-contact@example.com',
  repoUrl: 'https://github.com/YOUR-USERNAME/app-shield',
  turnstileSiteKey: '1x00000000000000000000AA'
};

export { toast };

const THEME_KEY = 'theme';

function savedTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

function applyTheme(mode) {
  document.documentElement.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'light' ? '#F6F5FF' : '#07070D');
}

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') ||
    (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
}

const NAV_ITEMS = [
  ['/shield.html', 'ID Shield', 'shield'],
  ['/scam.html', 'Scam Guard', 'alert'],
  ['/hygiene.html', 'Hygiene', 'check']
];

export function initChrome(pageTitle) {
  const saved = savedTheme();
  if (saved === 'light' || saved === 'dark') applyTheme(saved);

  document.title = pageTitle && pageTitle !== 'Home'
    ? `${pageTitle} — ${APP_CONFIG.name}`
    : `${APP_CONFIG.name} — ${APP_CONFIG.tagline}`;

  document.querySelectorAll('[data-app-name]').forEach(el => { el.textContent = APP_CONFIG.name; });
  document.querySelectorAll('[data-app-tagline]').forEach(el => { el.textContent = APP_CONFIG.tagline; });
  document.querySelectorAll('[data-contact-email]').forEach(el => {
    el.textContent = APP_CONFIG.contactEmail;
    if (el.tagName === 'A') el.href = `mailto:${APP_CONFIG.contactEmail}`;
  });
  document.querySelectorAll('[data-repo-url]').forEach(el => {
    if (el.tagName === 'A') el.href = APP_CONFIG.repoUrl;
  });

  const path = location.pathname === '/index.html' ? '/' : location.pathname;

  // ---------- Top bar ----------
  const headerHost = document.getElementById('site-header');
  if (headerHost) {
    headerHost.className = 'topbar';
    const inner = document.createElement('div');
    inner.className = 'topbar-inner';

    const brand = document.createElement('a');
    brand.className = 'brand-link';
    brand.href = '/';
    const img = document.createElement('img');
    img.src = '/icons/favicon.svg';
    img.alt = '';
    const span = document.createElement('span');
    span.textContent = APP_CONFIG.name;
    brand.append(img, span);

    const nav = document.createElement('nav');
    nav.className = 'nav-links';
    nav.setAttribute('aria-label', 'Main navigation');
    for (const [href, label] of NAV_ITEMS) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (path === href) a.classList.add('active');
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
      try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode: ignore */ }
      paintToggle();
    });
    right.append(nav, toggle);

    inner.append(brand, right);
    headerHost.replaceChildren(inner);
  }

  // ---------- Mobile bottom tab bar ----------
  if (!document.querySelector('.tabbar')) {
    const bar = document.createElement('nav');
    bar.className = 'tabbar';
    bar.setAttribute('aria-label', 'Quick navigation');
    const items = [['/', 'Home', 'home'], ...NAV_ITEMS];
    for (const [href, label, ic] of items) {
      const a = document.createElement('a');
      a.href = href;
      if (path === href) a.classList.add('active');
      const t = document.createElement('span');
      t.textContent = label;
      a.append(icon(ic), t);
      bar.appendChild(a);
    }
    document.body.appendChild(bar);
  }

  // ---------- Footer ----------
  const footerHost = document.getElementById('site-footer');
  if (footerHost) {
    footerHost.className = 'footer';
    const links = document.createElement('div');
    links.className = 'footer-links';
    const fItems = [
      ['/how-it-works.html', 'How it works'],
      ['/privacy.html', 'Privacy'],
      ['/terms.html', 'Terms'],
      ['/security.html', 'Security'],
      [APP_CONFIG.repoUrl, 'Open Source']
    ];
    for (const [href, label] of fItems) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
      links.appendChild(a);
    }
    const note = document.createElement('p');
    note.textContent = 'Informational safety tools only — not legal or financial advice. Sensitive processing happens locally in your browser.';
    footerHost.replaceChildren(links, note);
  }

  initFx();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

export function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
