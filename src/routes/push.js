import { json } from '../lib/util.js';
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
// Only real browser push services, so the server cannot be pointed at other sites.
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export const allowed = e => { try { const u = new URL(e); return u.protocol === 'https:' && !u.port && e.length < 600 && HOSTS.test(u.hostname); } catch { return false; } };

async function tables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS vapid (id INTEGER PRIMARY KEY, jwk TEXT, pub TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, circle TEXT)')
  ]);
}
// The key pair is created once on first use, so there is nothing to configure.
export async function vapid(db) {
  await tables(db);
  const read = () => db.prepare('SELECT jwk, pub FROM vapid WHERE id = 1').first();
  let row = await read();
  if (!row) {
    const k = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    await db.prepare('INSERT OR IGNORE INTO vapid VALUES (1,?,?)').bind(JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)), b64(await crypto.subtle.exportKey('raw', k.publicKey))).run();
    row = await read();
  }
  return row;
}
export async function savePush(db, circle, endpoint) {
  if (!allowed(endpoint)) return json({ error: 'bad_endpoint' }, 400);
  await tables(db);
  await db.prepare('INSERT OR REPLACE INTO push VALUES (?,?)').bind(endpoint, circle).run();
  return json({ ok: true });
}
export async function notify(db, circle) {
  const { jwk, pub } = await vapid(db);
  const rows = (await db.prepare('SELECT endpoint FROM push WHERE circle = ? LIMIT 5').bind(circle).all()).results;
  const key = await crypto.subtle.importKey('jwk', JSON.parse(jwk), EC, false, ['sign']);
  const part = o => b64(new TextEncoder().encode(JSON.stringify(o)));
  await Promise.all(rows.map(async ({ endpoint }) => {
    const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'mailto:hellosuraagh@gmail.com' })}`;
    const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body)));
    const res = await fetch(endpoint, { method: 'POST', headers: { TTL: '3600', Urgency: 'high', Authorization: `vapid t=${body}.${sig}, k=${pub}` }, signal: AbortSignal.timeout(4000) }).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) await db.prepare('DELETE FROM push WHERE endpoint = ?').bind(endpoint).run();
    else if (!res?.ok) console.error('push failed', res?.status);
  }));
}
