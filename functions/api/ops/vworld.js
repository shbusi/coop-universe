import { json } from '../../../lib/auth.js';

// 브라우저에서 브이월드를 직접 부르지 못할 때(CORS 등) 쓰는 서버 경유 호출. 허용한 경로만 통과시킨다.
const PATHS = new Set([
  'req/data', 'req/address', 'req/search',
  'ned/data/getLandUseAttr', 'ned/data/getIndvdLandPriceAttr', 'ned/data/ladfrlList',
  'ned/data/getPossessionAttr',
]);

export async function onRequestGet({ request, env }) {
  if (!env.VWORLD_KEY) return json({ error: 'VWORLD_KEY 가 설정되지 않았습니다.' }, 503);
  const url = new URL(request.url);
  const path = url.searchParams.get('path');
  if (!PATHS.has(path)) return json({ error: '허용되지 않은 경로' }, 400);
  const target = new URL(`https://api.vworld.kr/${path}`);
  for (const [k, v] of url.searchParams) if (!['path', 'key', 'domain'].includes(k)) target.searchParams.set(k, v);
  target.searchParams.set('key', env.VWORLD_KEY);
  if (env.VWORLD_DOMAIN) target.searchParams.set('domain', env.VWORLD_DOMAIN);
  try {
    const res = await fetch(target, { headers: { accept: 'application/json' } });
    const text = await res.text();
    try { return json(JSON.parse(text), res.ok ? 200 : 502); }
    catch { return json({ error: '브이월드 응답이 JSON 이 아닙니다.', status: res.status, body: text.slice(0, 300) }, 502); }
  } catch (e) {
    return json({ error: `브이월드 연결 실패: ${e.message}` }, 502);
  }
}
