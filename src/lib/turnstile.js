export async function verifyTurnstile(token, req, env) {
  if (!token || typeof token !== 'string') {
    return { ok: false, reason: 'missing_token' };
  }

  const host = new URL(req.url).hostname;
  if (host === '127.0.0.1' || host === 'localhost') {
    return { ok: true };
  }

  const secret = env.TURNSTILE_SECRET;
  if (!secret) {
    return { ok: false, reason: 'missing_secret' };
  }

  const body = new URLSearchParams({
    secret,
    response: token,
    remoteip: req.headers.get('CF-Connecting-IP') || ''
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: controller.signal
    });
    if (!res.ok) {
      return { ok: false, reason: `http_${res.status}` };
    }
    const data = await res.json();
    if (data.success === true) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: (data['error-codes'] || ['unknown_error']).join(',')
    };
  } catch (err) {
    return { ok: false, reason: `fetch_failed:${err?.name || 'error'}` };
  } finally {
    clearTimeout(timeoutId);
  }
}
