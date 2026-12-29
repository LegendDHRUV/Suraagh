// Writes your live address into link previews, robots.txt and the sitemap: node set-site.mjs https://your-site
import fs from 'node:fs';
const site = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9.-]+$/i.test(site)) { console.error('Give the full address, like https://suraagh.name.workers.dev'); process.exit(1); }
const pages = ['', '/xray', '/apk', '/pause', '/guard', '/golden', '/shield', '/trail', '/daily', '/hygiene', '/how-it-works', '/privacy', '/terms', '/security'];
fs.writeFileSync('public/robots.txt', `User-agent: *\nDisallow: /admin\nDisallow: /manage\nDisallow: /v\nDisallow: /view\nDisallow: /api/\nAllow: /\nSitemap: ${site}/sitemap.xml\n`.replace('Disallow: /v\n', 'Disallow: /v$\n'));
fs.writeFileSync('public/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + pages.map(p => `<url><loc>${site}${p || '/'}</loc></url>`).join('') + '</urlset>\n');
for (const p of pages) {
  const f = `public${p || '/index'}.html`;
  if (!fs.existsSync(f)) continue;
  const tags = `<!--og--><meta property="og:type" content="website"><meta property="og:title" content="Suraagh: every trap leaves a trace"><meta property="og:description" content="Check messages, app files and payment requests before you pay."><meta property="og:url" content="${site}${p || '/'}"><meta property="og:image" content="${site}/icons/og-card.png"><meta name="twitter:card" content="summary_large_image"><!--/og-->`;
  const html = fs.readFileSync(f, 'utf8').replace(/<!--og-->.*?<!--\/og-->\n?/s, '');
  fs.writeFileSync(f, html.replace('</head>', tags + '\n</head>'));
}
console.log('Site address set to ' + site);
