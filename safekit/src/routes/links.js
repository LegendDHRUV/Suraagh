import { json, sha256Hex, randomToken } from '../lib/util.js';
import { verifyTurnstile } from '../lib/turnstile.js';
import { allow, visitorKey, bump } from '../lib/ratelimit.js';

const TTL_SECONDS = { '1h': 3600, '6h': 21600, '24h': 86400 };

export async function createLink(req, env) {
  if (env.UPLOADS_ENABLED !== 'true') return json({ error: 'uploads_paused' }, 503);

  const body = await req.json().catch(() => null);
  if (!body) return json({ error: 'bad_json' }, 400);

  const turnstileCheck = await verifyTurnstile(body.turnstile, req, env);
  if (!turnstileCheck.ok) {
    return json({ error: `bot_check_failed (${turnstileCheck.reason})` }, 403);
  }

  const maxChars = Number(env.MAX_CIPHERTEXT_CHARS || 1400000);
  if (typeof body.ct !== 'string' || body.ct.length < 32 || body.ct.length > maxChars) {
    return json({ error: 'file_too_large' }, 413);
  }

  const ttl = TTL_SECONDS[body.ttl] || TTL_SECONDS['24h'];
  const maxViews = [1, 3, 5].includes(Number(body.maxViews)) ? Number(body.maxViews) : 1;
  const vk = await visitorKey(req, env);
  const dailyCap = Number(env.LINKS_PER_VISITOR_PER_DAY || 3);

  if (!(await allow(env, `link:${vk}`, dailyCap))) {
    return json({ error: 'daily_limit_reached' }, 429);
  }

  const id = randomToken(16);
  const deleteToken = randomToken(16);
  const now = Math.floor(Date.now() / 1000);

  await env.DB.prepare(
    'INSERT INTO links (id, ct, size, created_at, expires_at, max_views, delete_hash, pw) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    id, body.ct, body.ct.length, now, now + ttl, maxViews,
    await sha256Hex(deleteToken), body.pw ? 1 : 0
  ).run();

  await bump(env, 'links_created');
  return json({ id, deleteToken, expiresAt: now + ttl }, 201);
}

export async function linkMeta(id, env) {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT expires_at, max_views, views, pw FROM links WHERE id = ?'
  ).bind(id).first();

  if (!row || row.expires_at < now || row.views >= row.max_views) {
    return json({ error: 'gone' }, 404);
  }
  return json({
    expiresAt: row.expires_at,
    viewsLeft: row.max_views - row.views,
    pw: Boolean(row.pw)
  });
}

// Explicit POST burn: prevents chat app link-preview bots from consuming views.
export async function revealLink(id, req, env) {
  const now = Math.floor(Date.now() / 1000);
  const updated = await env.DB.prepare(
    'UPDATE links SET views = views + 1, last_view_at = ? ' +
    'WHERE id = ? AND expires_at > ? AND views < max_views'
  ).bind(now, id, now).run();

  if (!updated.meta.changes) return json({ error: 'gone' }, 404);

  const row = await env.DB.prepare(
    'SELECT ct, views, max_views FROM links WHERE id = ?'
  ).bind(id).first();

  if (!row) return json({ error: 'gone' }, 404);

  if (row.views >= row.max_views) {
    await env.DB.prepare('DELETE FROM links WHERE id = ?').bind(id).run();
  }
  await bump(env, 'links_revealed');
  return json({ ct: row.ct, viewsLeft: Math.max(0, row.max_views - row.views) });
}

export async function deleteLink(id, req, env) {
  const token = req.headers.get('x-delete-token') || '';
  if (!token) return json({ error: 'forbidden' }, 403);
  const res = await env.DB.prepare(
    'DELETE FROM links WHERE id = ? AND delete_hash = ?'
  ).bind(id, await sha256Hex(token)).run();
  return res.meta.changes ? json({ deleted: true }) : json({ error: 'forbidden' }, 403);
}

export async function reportLink(id, env) {
  await env.DB.prepare('DELETE FROM links WHERE id = ?').bind(id).run();
  await bump(env, 'reports');
  return json({ ok: true });
}