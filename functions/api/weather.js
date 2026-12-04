import { json } from '../../lib/auth.js';
import { weatherFor, WxError } from '../../lib/weather.js';

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  try {
    return json(await weatherFor(env, q.get('region'), q.get('area')), 200, { 'cache-control': 'public, max-age=600' });
  } catch (e) {
    return json({ error: e instanceof WxError ? e.code : 'server' }, e.status || 500);
  }
}
