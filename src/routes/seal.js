import { vapid, savePush, notify } from './push.js';
import { json } from '../lib/util.js';
import { visitorKey, allow } from '../lib/ratelimit.js';

let ready = false;
async function tables(db) {
  if (ready) return;
  await db.batch([
    'CREATE TABLE IF NOT EXISTS seals (id TEXT PRIMARY KEY, owner TEXT NOT NULL, code TEXT, purpose TEXT, issued_to TEXT, created INTEGER, cancelled INTEGER DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS checks (seal TEXT, at INTEGER, country TEXT)',
    'CREATE TABLE IF NOT EXISTS events (at INTEGER, visitor TEXT, name TEXT, page TEXT, detail TEXT, country TEXT, device TEXT)',
    'CREATE TABLE IF NOT EXISTS subs (email TEXT PRIMARY KEY, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS pauses (id TEXT PRIMARY KEY, owner TEXT, info TEXT, answer TEXT, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS guard (circle TEXT, pause TEXT PRIMARY KEY, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, salt TEXT, pass TEXT, guard TEXT, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS anchors (hash TEXT PRIMARY KEY, at INTEGER)',
    'CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER, day TEXT)'
  ].map(q => db.prepare(q)));
  ready = true;
}
const toHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const now = () => Math.floor(Date.now() / 1000);
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const clip = (v, n) => String(v || '').slice(0, n);

export async function api(req, env, path) {
  await tables(env.DB);
  const m = req.method;
  const country = req.cf?.country || '??';

  if (path === '/api/subscribe' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const email = clip(b.email, 120).trim().toLowerCase();
    if (b.consent !== true || !/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/.test(email)) return json({ error: 'bad_request' }, 400);
    if (!(await allow(env, 'e:' + await visitorKey(req, env), 5))) return json({ error: 'daily_limit' }, 429);
    await env.DB.prepare('INSERT OR IGNORE INTO subs VALUES (?,?)').bind(email, now()).run();
    return json({ ok: true });
  }

  const pause = path.match(/^\/api\/pause(?:\/([a-f0-9]{32}))?$/);
  if (pause) {
    await env.DB.prepare('DELETE FROM pauses WHERE at < ?').bind(now() - 86400).run();
    const b = m === 'POST' ? await req.json().catch(() => ({})) : {};
    const id = pause[1];
    if (!id) {
      if (m !== 'POST' || !/^[a-f0-9]{32}$/.test(b.id) || !/^[a-f0-9]{32}$/.test(b.key) || !b.info) return json({ error: 'bad_request' }, 400);
      if (!(await allow(env, 'p:' + await visitorKey(req, env), 20))) return json({ error: 'daily_limit' }, 429);
      await env.DB.prepare('INSERT OR IGNORE INTO pauses VALUES (?,?,?,?,?)').bind(b.id, await hash(b.key), clip(b.info, 1000), '', now()).run();
      if (/^[a-f0-9]{64}$/.test(b.circle)) await env.DB.prepare('INSERT OR IGNORE INTO guard VALUES (?,?,?)').bind(b.circle, b.id, now()).run();
      if (/^[a-f0-9]{64}$/.test(b.circle)) await notify(env.DB, b.circle).catch(e => console.error('push', e));
      return json({ ok: true });
    }
    if (m === 'POST') {
      if (!['stop', 'ok'].includes(b.answer)) return json({ error: 'bad_request' }, 400);
      // The person who asked cannot answer their own request from the same device.
      const key = req.headers.get('x-owner-key');
      const own = await env.DB.prepare('SELECT owner FROM pauses WHERE id = ?').bind(id).first();
      if (key && own && (await hash(key)) === own.owner) return json({ error: 'own_request' }, 403);
      await env.DB.prepare("UPDATE pauses SET answer = ? WHERE id = ? AND answer = ''").bind(b.answer, id).run();
    }
    const r = await env.DB.prepare('SELECT info, answer FROM pauses WHERE id = ?').bind(id).first();
    return r ? json(r) : json({ error: 'not_found' }, 404);
  }

  // Guardian inbox: only the holder of the secret can list. Parents hold just its hash.
  if (path === '/api/guard' && m === 'GET') {
    const secret = req.headers.get('x-guard-key') || '';
    if (!/^[a-f0-9]{32}$/.test(secret)) return json({ error: 'unauthorized' }, 401);
    const r = await env.DB.prepare('SELECT p.id, p.info, p.answer, p.at FROM guard g JOIN pauses p ON p.id = g.pause WHERE g.circle = ? AND p.at > ? ORDER BY p.at DESC LIMIT 30').bind(await hash(secret), now() - 86400).all();
    return json({ requests: r.results });
  }

  if (path.startsWith('/api/auth/') && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    const token = req.headers.get('x-session') || '';
    if (path === '/api/auth/logout') {
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await hash(token)).run();
      return json({ ok: true });
    }
    const email = clip(b.email, 120).trim().toLowerCase();
    const password = String(b.password || '');
    if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/.test(email) || !/^[a-f0-9]{64}$/.test(password)) return json({ error: 'Enter a valid email and password.' }, 400);
    if (!(await allow(env, 'l:' + await visitorKey(req, env), 20))) return json({ error: 'Too many tries. Try tomorrow.' }, 429);
    // The slow PBKDF2 step runs in the browser; the server only hashes its result, which fits the free-plan CPU limit.
    const derive = salt => hash(salt + password);
    const rand = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
    let user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (path === '/api/auth/signup') {
      if (user) return json({ error: 'This email already has an account. Sign in.' }, 409);
      const salt = rand();
      user = { guard: rand() };
      if (b.news === true) await env.DB.prepare('INSERT OR IGNORE INTO subs VALUES (?,?)').bind(email, now()).run();
      await env.DB.prepare('INSERT INTO users VALUES (?,?,?,?,?)').bind(email, salt, await derive(salt), user.guard, now()).run();
    } else if (path !== '/api/auth/login' || !user || (await derive(user.salt)) !== user.pass) {
      return json({ error: 'Wrong email or password.' }, 401);
    }
    const session = rand() + rand();
    await env.DB.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await hash(session), email, now()).run();
    return json({ ok: true, email, session, guard: user.guard });
  }

  if (path === '/api/push/key' && m === 'GET') return json({ key: (await vapid(env.DB)).pub });
  if (path === '/api/push/sub' && m === 'POST') {
    const secret = req.headers.get('x-guard-key') || '';
    if (!/^[a-f0-9]{32}$/.test(secret)) return json({ error: 'unauthorized' }, 401);
    if (!(await allow(env, 'n:' + await visitorKey(req, env), 30))) return json({ error: 'daily_limit' }, 429);
    const b = await req.json().catch(() => ({}));
    return savePush(env.DB, await hash(secret), String(b.endpoint || ''));
  }

  if (path === '/api/mail/list' && m === 'GET') {
    if (!env.MAIL_KEY || req.headers.get('x-mail-key') !== env.MAIL_KEY) return json({ error: 'unauthorized' }, 401);
    const rows = (await env.DB.prepare('SELECT email FROM subs ORDER BY email').all()).results;
    const origin = new URL(req.url).origin;
    return json({ list: await Promise.all(rows.map(async ({ email }) => ({ email, unsubscribe: `${origin}/api/mail/stop?e=${encodeURIComponent(email)}&t=${await hash(email + env.MAIL_KEY)}` }))) });
  }
  if (path === '/api/mail/stop') {
    const u = new URL(req.url);
    const email = u.searchParams.get('e') || '';
    if (!env.MAIL_KEY || u.searchParams.get('t') !== await hash(email + env.MAIL_KEY)) return json({ error: 'bad_link' }, 400);
    // A button, so that mail scanners opening the link do not unsubscribe anyone.
    const done = m === 'POST';
    if (done) await env.DB.prepare('DELETE FROM subs WHERE email = ?').bind(email).run();
    return new Response(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:24px">${done ? 'You are unsubscribed from Suraagh emails.' : '<form method="post"><button>Unsubscribe from Suraagh emails</button></form>'}`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }

  if (path === '/api/t' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (!['view', 'scan', 'xray', 'mask', 'seal', 'apk'].includes(b.e)) return json({ ok: false }, 400);
    const who = await visitorKey(req, env);
    if (!(await allow(env, 't:' + who, 300))) return json({ ok: false }, 429);
    const ua = req.headers.get('user-agent') || '';
    const device = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows' : 'Other';
    const detail = ['high', 'suspicious', 'low'].includes(b.d) ? b.d : '';
    await env.DB.prepare('DELETE FROM events WHERE at < ?').bind(now() - 90 * 86400).run();
    await env.DB.prepare('INSERT INTO events VALUES (?,?,?,?,?,?,?)').bind(now(), who, b.e, clip(b.p, 40), detail, country, device).run();
    return json({ ok: true });
  }

  if (path === '/api/admin' && m === 'GET') {
    if (!(await allow(env, 'adm:' + await visitorKey(req, env), 50))) return json({ error: 'daily_limit' }, 429);
    if (!env.ADMIN_KEY || req.headers.get('x-admin-key') !== env.ADMIN_KEY) return json({ error: 'unauthorized' }, 401);
    const since = now() - 30 * 86400;
    const q = async sql => (await env.DB.prepare(sql).bind(since).all()).results;
    return json({
      accounts: await q('SELECT email, at FROM users WHERE at > ? - 9999999999 ORDER BY at DESC LIMIT 500'),
      subscribers: await q('SELECT email, at FROM subs WHERE at > ? - 9999999999 ORDER BY at DESC LIMIT 500'),
      daily: await q("SELECT date(at,'unixepoch') day, COUNT(DISTINCT visitor) visitors, SUM(name='view') views FROM events WHERE at > ? GROUP BY day ORDER BY day DESC"),
      pages: await q("SELECT page, COUNT(*) n FROM events WHERE at > ? AND name='view' GROUP BY page ORDER BY n DESC LIMIT 15"),
      actions: await q("SELECT name, detail, COUNT(*) n FROM events WHERE at > ? AND name!='view' GROUP BY name, detail ORDER BY n DESC"),
      places: await q('SELECT country, device, COUNT(DISTINCT visitor) n FROM events WHERE at > ? GROUP BY country, device ORDER BY n DESC LIMIT 20'),
      recent: await q('SELECT at, visitor, name, page, detail, country, device FROM events WHERE at > ? ORDER BY at DESC LIMIT 50')
    });
  }

  const an = path.match(/^\/api\/anchor\/([a-f0-9]{64})$/);
  if (an) {
    if (m === 'POST') {
      if (!(await allow(env, 'a:' + await visitorKey(req, env), 30))) return json({ error: 'daily_limit' }, 429);
      await env.DB.prepare('INSERT OR IGNORE INTO anchors VALUES (?,?)').bind(an[1], now()).run();
    }
    const r = await env.DB.prepare('SELECT at FROM anchors WHERE hash = ?').bind(an[1]).first();
    return json({ at: r?.at || null });
  }

  if (path === '/api/seal' && m === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (!/^[a-f0-9]{24}$/.test(b.id) || !/^[a-f0-9]{32}$/.test(b.key)) return json({ error: 'bad_request' }, 400);
    if (!(await allow(env, 's:' + await visitorKey(req, env), 40))) return json({ error: 'daily_limit' }, 429);
    await env.DB.prepare('INSERT OR IGNORE INTO seals (id, owner, code, purpose, issued_to, created) VALUES (?,?,?,?,?,?)')
      .bind(b.id, await hash(b.key), clip(b.code, 10), clip(b.purpose, 80), clip(b.to, 60), now()).run();
    return json({ ok: true });
  }

  const hit = path.match(/^\/api\/seal\/([a-f0-9]{24})$/);
  if (!hit) return json({ error: 'not_found' }, 404);
  const row = await env.DB.prepare('SELECT * FROM seals WHERE id = ?').bind(hit[1]).first();
  if (!row) return json({ error: 'not_found' }, 404);
  const key = req.headers.get('x-owner-key');
  if (key) {
    if ((await hash(key)) !== row.owner) return json({ error: 'unauthorized' }, 401);
    if (m === 'DELETE') await env.DB.prepare('UPDATE seals SET cancelled = ? WHERE id = ?').bind(now(), row.id).run();
    const c = await env.DB.prepare('SELECT COUNT(*) n, MAX(at) last FROM checks WHERE seal = ?').bind(row.id).first();
    return json({ checks: c.n, last: c.last, cancelled: m === 'DELETE' || Boolean(row.cancelled) });
  }
  if (m !== 'GET') return json({ error: 'unauthorized' }, 401);
  if (await allow(env, 'c:' + await visitorKey(req, env), 100)) {
    await env.DB.prepare('INSERT INTO checks VALUES (?,?,?)').bind(row.id, now(), country).run();
  }
  return json({ code: row.code, purpose: row.purpose, to: row.issued_to, created: row.created, cancelled: row.cancelled });
}
