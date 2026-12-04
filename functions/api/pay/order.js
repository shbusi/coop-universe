import { json } from '../../../lib/auth.js';
import { createOrder, PayError } from '../../../lib/paypal.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await readSmall(request);
    return json(await createOrder(env, body.tier), 200, { 'cache-control': 'no-store' });
  } catch (e) {
    return json({ error: e instanceof PayError ? e.code : 'server' }, e.status || 500);
  }
}

export async function readSmall(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw new PayError('bad_origin', 403);
  const text = await request.text();
  if (text.length > 2000) throw new PayError('too_large', 413);
  try { return JSON.parse(text || '{}'); } catch { throw new PayError('bad_json', 400); }
}
