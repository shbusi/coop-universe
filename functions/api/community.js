import { json } from '../../lib/auth.js';
import { loadState } from '../../lib/state.js';
import { twinView } from '../../lib/twin.js';
import { communityView } from '../../lib/community.js';

export async function twinParts(env) {
  const tw = await twinView(await loadState(env));
  return { tw, incubating: tw.incubating, hatched: tw.events.filter((e) => e.type === 'hatch').map((e) => ({ batch: e.batch, count: e.count })) };
}

// GET: 열린 투표 · 결과 · 입양 · 예상 요약 · 정확한 주 (공개, 30초 캐시)
export async function onRequestGet({ env }) {
  const { incubating, hatched } = await twinParts(env);
  return json(await communityView(env, incubating, hatched), 200, { 'cache-control': 'public, max-age=30', 'access-control-allow-origin': '*' });
}
