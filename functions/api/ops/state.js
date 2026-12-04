import { json } from '../../../lib/auth.js';
import { loadState, saveState } from '../../../lib/state.js';

export const onRequestGet = async ({ env }) => json(await loadState(env));

export async function onRequestPut({ request, env }) {
  if (!env.STATE) return json({ error: 'KV 바인딩(STATE)이 없습니다.' }, 503);
  const text = await request.text();
  if (text.length > 1_000_000) return json({ error: '데이터가 너무 큽니다.' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: '잘못된 JSON' }, 400); }
  return json(await saveState(env, body));
}
