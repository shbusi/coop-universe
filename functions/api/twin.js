import { loadState } from '../../lib/state.js';
import { twinView } from '../../lib/twin.js';

// 디지털 트윈 공개 API — 게임과 외부 도구가 읽는다. 공개 스위치를 켠 개체 · 배치만 포함.
export async function onRequestGet({ env }) {
  const body = JSON.stringify(await twinView(await loadState(env)));
  return new Response(body, { headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'public, max-age=60',
    'access-control-allow-origin': '*',
  } });
}
