import { json } from '../lib/util.js';
import { allow, visitorKey } from '../lib/ratelimit.js';

const TWO_LEVEL = ['co', 'com', 'org', 'net', 'gov', 'ac', 'nic', 'edu', 'res', 'ind'];

function getRootDomain(host) {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const last = parts[parts.length - 1];
  const second = parts[parts.length - 2];
  const take = last.length === 2 && TWO_LEVEL.includes(second) ? 3 : 2;
  return parts.slice(-take).join('.');
}

function isPrivateHost(host) {
  return (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host.includes(':')
  );
}

async function fetchRdap(rootDomain) {
  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(rootDomain)}`, {
      headers: { accept: 'application/rdap+json, application/json' },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    const events = Array.isArray(data.events) ? data.events : [];
    const reg = events.find(e => e.eventAction === 'registration') || events.find(e => e.eventAction === 'created');
    const createdAt = reg?.eventDate || null;
    const ageDays = createdAt ? Math.max(0, Math.floor((Date.now() -Date.parse(createdAt)) / 86400000)) : null;

    let registrar = '';
    const entities = Array.isArray(data.entities) ? data.entities : [];
    const regEntity = entities.find(ent => Array.isArray(ent.roles) && ent.roles.includes('registrar'));
    if (regEntity && Array.isArray(regEntity.vcardArray) && Array.isArray(regEntity.vcardArray[1])) {
      const fn = regEntity.vcardArray[1].find(row => row[0] === 'fn');
      if (fn && typeof fn[3] === 'string') registrar = fn[3];
    }
    return { createdAt, ageDays, registrar };
  } catch {
    return null;
  }
}

async function fetchDns(host, type) {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
      {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(3000)
      }
    );
    if (!res.ok) return false;
    const data = await res.json();
    return Array.isArray(data.Answer) && data.Answer.length > 0;
  } catch {
    return false;
  }
}

export async function domainCheck(req, env) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.url !== 'string') return json({ error: 'bad_url' }, 400);

  const vk = await visitorKey(req, env);
  if (!(await allow(env, `dom:${vk}`, 40))) return json({ error: 'daily_limit' }, 429);

  let parsed;
  try {
    const raw = body.url.trim();
    parsed = new URL(raw.startsWith('http://') || raw.startsWith('https://') ? raw : 'https://' + raw);
  } catch {
    return json({ error: 'bad_url' }, 400);
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || !host.includes('.') || isPrivateHost(host)) {
    return json({ error: 'bad_url' }, 400);
  }

  const rootDomain = getRootDomain(host);
  const [rdap, hasA, hasMx] = await Promise.all([
    fetchRdap(rootDomain),
    fetchDns(host, 'A'),
    fetchDns(rootDomain, 'MX')
  ]);
  const signals = [];

  if (rdap && typeof rdap.ageDays === 'number') {
    if (rdap.ageDays <= 14) {
      signals.push({
        id: 'brand_new_domain',
        label: `Newly registered domain (${rdap.ageDays} day${rdap.ageDays === 1 ? '' : 's'} old)`,
        evidence: `${rootDomain} registered ${rdap.createdAt.slice(0, 10)}`,
        weight: 45,
        en: 'Most phishing and fake offer sites are registered less than 14 days before being shared.',
        hi: 'Zyadatar fake aur phishing websites share hone se 14 din pehle hi register ki jaati hain.'
      });
    } else if (rdap.ageDays <= 60) {
      signals.push({
        id: 'young_domain',
        label: `Recently registered domain (${rdap.ageDays} days old)`,
        evidence: `${rootDomain} registered ${rdap.createdAt.slice(0, 10)}`,
        weight: 22,
        en: 'This domain is under 2 months old. Verify carefully before entering credentials or paying.',
        hi: 'Yeh website 2 mahine se bhi kam purani hai. Paise ya details dene se pehle zaroor jaanchein.'
      });
    }
  }

  if (!hasMx && hasA) {
    signals.push({
      id: 'no_mail_server',
      label: 'Domain has no official mail servers (MX)',
      evidence: rootDomain,
      weight: 8,
      en: 'Established banks and companies almost always configure official email records on their domain.',
      hi: 'Asli banks aur companies ke domain par official email records (MX) hamesha set hote hain.'
    });
  }

  return json({
    ok: true,
    host,
    rootDomain,
    createdAt: rdap?.createdAt || null,
    ageDays: rdap?.ageDays ?? null,
    registrar: rdap?.registrar || '',
    hasA,
    hasMx,
    signals
  });
}
