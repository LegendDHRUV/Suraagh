import { json } from './lib/util.js';
import {
  createLink,
  linkMeta,
  revealLink,
  deleteLink,
  reportLink
} from './routes/links.js';
import { explain } from './routes/explain.js';
import { unshorten } from './routes/unshorten.js';

export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);
      const { pathname } = url;
      const method = req.method.toUpperCase();

      if (pathname === '/api/health' && method === 'GET') {
        return json({
          ok: true,
          service: 'safekit',
          ts: Math.floor(Date.now() / 1000)
        });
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
          error: 'internal_error',
          message: err instanceof Error ? err.message : String(err)
        },
        500
      );
    }
  }
};