export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
 
export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/health') {
      return json({ ok: true, time: new Date().toISOString() });
    }
    if (pathname.startsWith('/api/')) {
      return json({ error: 'not_found' }, 404);
    }
    if (env.ASSETS) {
  return env.ASSETS.fetch(req);
}
return new Response('Not found', { status: 404 });
  }

}
