// Central config: update these four fields in Phase 9 when you finalize branding.
export const APP_CONFIG = {
  name: 'AppShield',
  tagline: 'Cover digits, stamp a purpose, share expiring links, and spot scams.',
  contactEmail: 'security-contact@example.com',
  repoUrl: 'https://github.com/YOUR-USERNAME/app-shield',
  turnstileSiteKey: '0x4AAAAAAGd4dhW34_DKm9uN'
};

export function initChrome(pageTitle) {
  document.title = pageTitle ? `${pageTitle} — ${APP_CONFIG.name}` : APP_CONFIG.name;

  document.querySelectorAll('[data-app-name]').forEach(el => {
    el.textContent = APP_CONFIG.name;
  });
  document.querySelectorAll('[data-app-tagline]').forEach(el => {
    el.textContent = APP_CONFIG.tagline;
  });
  document.querySelectorAll('[data-contact-email]').forEach(el => {
    el.textContent = APP_CONFIG.contactEmail;
    if (el.tagName === 'A') el.href = `mailto:${APP_CONFIG.contactEmail}`;
  });
  document.querySelectorAll('[data-repo-url]').forEach(el => {
    if (el.tagName === 'A') el.href = APP_CONFIG.repoUrl;
  });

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
    const items = [
      ['/shield.html', 'ID Shield'],
      ['/scam.html', 'Scam Guard'],
      ['/hygiene.html', 'Hygiene']
    ];
    for (const [href, label] of items) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      nav.appendChild(a);
    }
    inner.append(brand, nav);
    headerHost.replaceChildren(inner);
  }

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

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

export function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}