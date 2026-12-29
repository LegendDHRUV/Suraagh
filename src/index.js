import { json } from './lib/util.js';
import {
  createLink,
  linkMeta,
  revealLink,
  deleteLink,
  reportLink
} from './routes/links.js';
import { api as sealApi } from './routes/seal.js';
import { explain } from './routes/explain.js';
import { unshorten } from './routes/unshorten.js';
import { domainCheck } from './routes/domain-check.js';
import {
  createBeamRoom,
  getBeamRoom,
  sendBeamPayload,
  ackBeamPayload,
  postBeamSignal,
  deleteBeamRoom
} from './routes/beam.js';

export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);
      const { pathname } = url;
      const method = req.method.toUpperCase();

      if (pathname === '/api/health' && method === 'GET') {
        return json({
          ok: true,
          service: 'suraagh',
          ts: Math.floor(Date.now() / 1000)
        });
      }

      if (pathname === '/api/t' || pathname === '/api/subscribe' || pathname === '/api/pause' || pathname === '/api/guard' || pathname.startsWith('/api/mail/') || pathname.startsWith('/api/push/') || pathname.startsWith('/api/auth/') || pathname.startsWith('/api/pause/') || pathname === '/api/admin' || pathname === '/api/seal' || pathname.startsWith('/api/seal/') || pathname.startsWith('/api/anchor/')) {
        return await sealApi(req, env, pathname);
      }

      if (pathname === '/api/links' && method === 'POST') {
        return await createLink(req, env);
      }

      if (pathname === '/api/explain' && method === 'POST') {
        return await explain(req, env);
      }

      if (pathname === '/api/unshorten' && method === 'POST') {
        return await unshorten(req, env);
      }

      if (pathname === '/api/domain-check' && method === 'POST') {
        return await domainCheck(req, env);
      }

      if (pathname === '/api/beam/room' && method === 'POST') {
        return await createBeamRoom(req, env);
      }

      const beamMatch = pathname.match(/^\/api\/beam\/room\/(\d{4})(?:\/(send|ack|signal))?$/);
      if (beamMatch) {
        const pin = beamMatch[1];
        const action = beamMatch[2] || '';

        if (!action && method === 'GET') return await getBeamRoom(pin, req, env);
        if (!action && method === 'DELETE') return await deleteBeamRoom(pin, req, env);
        if (action === 'send' && method === 'POST') return await sendBeamPayload(pin, req, env);
        if (action === 'ack' && method === 'POST') return await ackBeamPayload(pin, req, env);
        if (action === 'signal' && method === 'POST') return await postBeamSignal(pin, req, env);

        return json({ error: 'method_not_allowed' }, 405);
      }

      if (pathname === '/scam' || pathname === '/scam.html') {
        return Response.redirect(`${url.origin}/xray`, 301);
      }

      if (pathname === '/xray' && method === 'POST') {
        return Response.redirect(`${url.origin}/xray`, 303);
      }

      const linkMatch = pathname.match(/^\/api\/links\/([^/]+)(?:\/(meta|reveal|report))?$/);
      if (linkMatch) {
        const id = decodeURIComponent(linkMatch[1]);
        const action = linkMatch[2] || '';

        if ((!action || action === 'meta') && method === 'GET') {
          return await linkMeta(id, env);
        }
        if (!action && method === 'DELETE') {
          return await deleteLink(id, req, env);
        }
        if (action === 'reveal' && method === 'POST') {
          return await revealLink(id, req, env);
        }
        if (action === 'report' && method === 'POST') {
          return await reportLink(id, env);
        }

        return json({ error: 'method_not_allowed' }, 405);
      }

      if (pathname === '/favicon.ico') {
        if (env.ASSETS) {
          const iconRes = await env.ASSETS.fetch(req);
          if (iconRes.status !== 404) return iconRes;
        }
        return new Response(null, { status: 204 });
      }

      if (env.ASSETS) {
        return await env.ASSETS.fetch(req);
      }

      return new Response('ASSETS binding missing in wrangler.toml', { status: 500 });
    } catch (err) {
      console.error('Worker error:', err);
      return json(
        {
          error: 'internal_error'
        },
        500
      );
    }
  }
};
