// 공개: 시즌 종목 목록 · 순위 · 주 컵 (30초 캐시)
import { json } from '../../lib/auth.js';
import { eventsView } from '../../lib/events.js';

export async function onRequestGet({ env }) {
  return json(await eventsView(env), 200, { 'cache-control': 'public, max-age=30', 'access-control-allow-origin': '*' });
}
