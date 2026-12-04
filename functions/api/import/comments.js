// POST: GitHub Actions 가 유튜브 댓글을 넘긴다. Authorization: Bearer <IMPORT_TOKEN> (Cloudflare 비밀값과 GitHub 비밀값이 같아야 한다)
import { json } from '../../../lib/auth.js';
import { importComments } from '../../../lib/community.js';
import { twinParts } from '../community.js';

const enc = new TextEncoder();
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

export async function onRequestPost({ request, env }) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.IMPORT_TOKEN || !token || !(await same(token, env.IMPORT_TOKEN))) return json({ error: 'unauthorized' }, 401);
  const text = await request.text();
  if (text.length > 500000) return json({ error: 'too_large' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'bad_json' }, 400); }
  const target = body.poll ? { poll: String(body.poll) } : body.batch ? { batch: String(body.batch) } : null;
  if (!target || !Array.isArray(body.items)) return json({ error: 'bad_request' }, 400);
  const items = body.items.filter((i) => i && typeof i.author === 'string' && typeof i.text === 'string');
  return json(await importComments(env, target, items, (await twinParts(env)).incubating));
}
