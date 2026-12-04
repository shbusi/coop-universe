// 운영자: 시즌 종목 저장 (/api/ops 아래라 로그인 필요)
import { json } from '../../../lib/auth.js';
import { getEvents, saveEvents } from '../../../lib/events.js';

export async function onRequestGet({ env }) {
  return json({ events: await getEvents(env) });
}
export async function onRequestPut({ request, env }) {
  try {
    const text = await request.text();
    if (text.length > 200000) return json({ error: 'too_large' }, 413);
    return json({ events: await saveEvents(env, JSON.parse(text)) });
  } catch (e) {
    return json({ error: e.code || e.message }, e.status || 400);
  }
}
