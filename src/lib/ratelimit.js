const utcDay = () => new Date().toISOString().slice(0, 10);

// Privacy-safe rate limit key: hashed IP with daily rotating salt (never stores raw IPs).
export async function visitorKey(req, env) {
  const ip =
    req.headers.get('CF-Connecting-IP') ||
    req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local';
  const salt = env.SALT || 'dev';
  const payload = `${ip}|${salt}|${utcDay()}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function allow(env, key, limit) {
  const numericLimit = Number(limit);
  if (!Number.isFinite(numericLimit) || numericLimit <= 0) {
    return false;
  }

  const day = utcDay();
  const row = await env.DB.prepare(
    'INSERT INTO rate (k, n, day) VALUES (?, 1, ?) ' +
      'ON CONFLICT(k) DO UPDATE SET ' +
      'n = CASE WHEN rate.day = excluded.day THEN rate.n + 1 ELSE 1 END, ' +
      'day = excluded.day ' +
      'RETURNING n'
  )
    .bind(key, day)
    .first();

  return (row?.n || 0) <= numericLimit;
}

export async function bump(env, name) {
  const day = utcDay();
  await env.DB.prepare(
    'INSERT INTO counters (name, day, n) VALUES (?, ?, 1) ' +
      'ON CONFLICT(name, day) DO UPDATE SET n = counters.n + 1'
  )
    .bind(name, day)
    .run();
}
