// BACKEND WORKER FILE: src/routes/beam.js
const ROOM_TTL_SEC = 600;
const MAX_RELAY_CHARS = 750000;
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

let tableReady = false;
async function ensureBeamsTable(db) {
  if (tableReady || !db) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS beams (
      pin TEXT PRIMARY KEY,
      host_token TEXT NOT NULL,
      pub_key TEXT NOT NULL,
      device_name TEXT NOT NULL DEFAULT 'Screen',
      payload TEXT,
      signals TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`
  ).run();
  tableReady = true;
}

function randomPin() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(1000 + (arr[0] % 9000));
}

function randomToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function validPin(pin) {
  return /^\d{4}$/.test(String(pin || ''));
}

export async function createBeamRoom(req, env) {
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const body = await req.json().catch(() => null);
  if (!body || !body.pubKey || typeof body.pubKey !== 'object') {
    return json({ error: 'bad_request' }, 400);
  }
  const deviceName = String(body.deviceName || 'Receiving Screen').slice(0, 40);
  const pubKeyStr = JSON.stringify(body.pubKey);
  if (pubKeyStr.length > 2048) return json({ error: 'bad_key' }, 400);

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM beams WHERE expires_at <= ?').bind(now).run();

  const hostToken = randomToken();
  const expiresAt = now + ROOM_TTL_SEC;

  for (let attempt = 0; attempt < 8; attempt++) {
    const pin = randomPin();
    const res = await env.DB.prepare(
      `INSERT OR IGNORE INTO beams (pin, host_token, pub_key, device_name, payload, signals, created_at, expires_at)
       VALUES (?, ?, ?, ?, NULL, '[]', ?, ?)`
    ).bind(pin, hostToken, pubKeyStr, deviceName, now, expiresAt).run();

    if (res.meta && res.meta.changes > 0) {
      return json({ ok: true, pin, hostToken, expiresAt });
    }
  }

  return json({ error: 'room_busy' }, 503);
}

export async function getBeamRoom(pin, req, env) {
  if (!validPin(pin)) return json({ error: 'bad_pin' }, 400);
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT pin, host_token, pub_key, device_name, payload, signals, expires_at FROM beams WHERE pin = ? AND expires_at > ?'
  ).bind(pin, now).first();

  if (!row) return json({ error: 'room_not_found' }, 404);

  const hostToken = req.headers.get('x-host-token') || '';
  const isHost = hostToken && hostToken === row.host_token;

  return json({
    ok: true,
    pin: row.pin,
    deviceName: row.device_name,
    pubKey: JSON.parse(row.pub_key),
    expiresAt: row.expires_at,
    hasPayload: Boolean(row.payload),
    payload: isHost && row.payload ? JSON.parse(row.payload) : null,
    signals: JSON.parse(row.signals || '[]')
  });
}
export async function sendBeamPayload(pin, req, env) {
  if (!validPin(pin)) return json({ error: 'bad_pin' }, 400);
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const body = await req.json().catch(() => null);
  if (!body || !body.senderPubKey || typeof body.ct !== 'string' || typeof body.iv !== 'string') {
    return json({ error: 'bad_payload' }, 400);
  }

  if (body.ct.length > MAX_RELAY_CHARS) {
    return json({ error: 'use_p2p_channel' }, 413);
  }

  const now = Math.floor(Date.now() / 1000);
  const packet = JSON.stringify({
    id: randomToken().slice(0, 12),
    senderPubKey: body.senderPubKey,
    iv: body.iv,
    ct: body.ct,
    kind: String(body.kind || 'text').slice(0, 16),
    fileName: String(body.fileName || '').slice(0, 120),
    fileType: String(body.fileType || '').slice(0, 80),
    printSafe: Boolean(body.printSafe),
    ts: now
  });

  const res = await env.DB.prepare(
    'UPDATE beams SET payload = ? WHERE pin = ? AND expires_at > ?'
  ).bind(packet, pin, now).run();

  if (!res.meta || res.meta.changes === 0) {
    return json({ error: 'room_not_found' }, 404);
  }

  return json({ ok: true });
}

export async function ackBeamPayload(pin, req, env) {
  if (!validPin(pin)) return json({ error: 'bad_pin' }, 400);
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const hostToken = req.headers.get('x-host-token') || '';
  if (!hostToken) return json({ error: 'unauthorized' }, 401);

  await env.DB.prepare(
    'UPDATE beams SET payload = NULL WHERE pin = ? AND host_token = ?'
  ).bind(pin, hostToken).run();

  return json({ ok: true });
}
export async function postBeamSignal(pin, req, env) {
  if (!validPin(pin)) return json({ error: 'bad_pin' }, 400);
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const body = await req.json().catch(() => null);
  if (!body || typeof body.ct !== 'string' || typeof body.iv !== 'string') {
    return json({ error: 'bad_signal' }, 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const entry = JSON.stringify({
    id: randomToken().slice(0, 10),
    from: body.from === 'receiver' ? 'receiver' : 'sender',
    kind: body.kind === 'sdp' ? 'sdp' : 'ice',
    senderPubKey: body.senderPubKey || null,
    iv: body.iv,
    ct: body.ct
  });

  const res = await env.DB.prepare(
    `UPDATE beams
     SET signals = json_insert(COALESCE(signals, '[]'), '$[#]', json(?))
     WHERE pin = ? AND expires_at > ?`
  ).bind(entry, pin, now).run();

  if (!res.meta || res.meta.changes === 0) {
    return json({ error: 'room_not_found' }, 404);
  }

  return json({ ok: true });
}

export async function deleteBeamRoom(pin, req, env) {
  if (!validPin(pin)) return json({ error: 'bad_pin' }, 400);
  if (!env.DB) return json({ error: 'db_missing' }, 500);
  await ensureBeamsTable(env.DB);

  const hostToken = req.headers.get('x-host-token') || '';
  if (!hostToken) return json({ error: 'unauthorized' }, 401);

  await env.DB.prepare(
    'DELETE FROM beams WHERE pin = ? AND host_token = ?'
  ).bind(pin, hostToken).run();

  return json({ ok: true });
}
