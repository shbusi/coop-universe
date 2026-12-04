import { json } from '../../lib/auth.js';
import { statesView, join, TeamError } from '../../lib/teams.js';
import { readSmall } from './pay/order.js';

// GET: 주별 참여 수 · 시즌 · 라이벌 · 순위 (공개, 1분 캐시)
export async function onRequestGet({ env }) {
  return json(await statesView(env), 200, { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' });
}

// POST { area, prev }: 내 닭장 주를 팀 수에 더한다 (이전 주는 뺀다)
export async function onRequestPost({ request, env }) {
  try {
    const body = await readSmall(request);
    const teams = await join(env, { area: String(body.area || ''), prev: body.prev ? String(body.prev) : null, ip: request.headers.get('cf-connecting-ip') || '' });
    return json({ teams });
  } catch (e) {
    const status = e.status || 500;
    return json({ error: e.code || 'server' }, status);
  }
}
