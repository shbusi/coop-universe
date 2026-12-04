import { isAuthed, json } from '../lib/auth.js';

// /ops 와 /api/ops 아래는 로그인한 운영자만 접근할 수 있다.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  let path = url.pathname;
  try { path = decodeURIComponent(path); } catch {}
  path = path.toLowerCase().replace(/\/{2,}/g, '/');

  const isApi = path === '/api/ops' || path.startsWith('/api/ops/');
  const isPage = path === '/ops' || path.startsWith('/ops/') || path.startsWith('/ops.');
  if ((isApi || isPage) && !(await isAuthed(request, env))) {
    return isApi ? json({ error: 'unauthorized' }, 401) : Response.redirect(new URL('/login', url), 302);
  }

  const res = await next();
  if (isApi || isPage) {
    const r = new Response(res.body, res);
    r.headers.set('cache-control', 'no-store');
    r.headers.set('x-robots-tag', 'noindex');
    return r;
  }
  return res;
}
