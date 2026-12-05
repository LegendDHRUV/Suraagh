import { json } from '../lib/util.js';
import { allow, visitorKey } from '../lib/ratelimit.js';
 
export async function unshorten(req, env) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.url !== 'string') return json({ error: 'bad_url' }, 400);
 
  const vk = await visitorKey(req, env);
  if (!(await allow(env, `unsh:${vk}`, 30))) return json({ error: 'daily_limit' }, 429);
 
  let cur;
  try {
    const raw = body.url.startsWith('http') ? body.url : 'https://' + body.url;
    cur = new URL(raw);
  } catch {
    return json({ error: 'bad_url' }, 400);
  }
 
  const chain = [cur.href];
  for (let hop = 0; hop < 5; hop++) {
    if (!['http:', 'https:'].includes(cur.protocol) || cur.port) break;
    let res;
    try {
      res = await fetch(cur.href, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(3000),
        headers: { 'user-agent': 'LinkSafetyCheck/1.0' }
      });
    } catch {
      break;
    }
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      try {
        cur = new URL(loc, cur);
        chain.push(cur.href);
      } catch {
        break;
      }
    } else {
      break;
    }
  }
  return json({ final: chain[chain.length - 1], hops: chain.length - 1, chain });
}
