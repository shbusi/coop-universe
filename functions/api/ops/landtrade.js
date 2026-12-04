import { json } from '../../../lib/auth.js';
import { parseItems, apiError, normalize } from '../../../lib/landtrade.js';

// GET /api/ops/landtrade?lawd=44200&months=12  →  최근 N개월 토지 매매 실거래 (시군구 단위)
const ENDPOINT = 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade';

function monthsBack(n) {
  const out = [], d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) { d.setMonth(d.getMonth() - 1); out.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`); }
  return out; // 지난달부터 (이번 달은 신고가 덜 모여 제외)
}

async function fetchMonth(env, lawd, ym) {
  const cacheKey = `lt:${lawd}:${ym}`;
  const cached = env.STATE && (await env.STATE.get(cacheKey));
  if (cached) return JSON.parse(cached);
  const items = [];
  for (let page = 1; page <= 10; page++) {
    const u = new URL(ENDPOINT);
    u.searchParams.set('serviceKey', env.DATA_GO_KR_KEY);
    u.searchParams.set('LAWD_CD', lawd);
    u.searchParams.set('DEAL_YMD', ym);
    u.searchParams.set('pageNo', String(page));
    u.searchParams.set('numOfRows', '1000');
    const xml = await (await fetch(u)).text();
    const err = apiError(xml);
    if (err) throw new Error(`공공데이터포털: ${err}`);
    const got = parseItems(xml);
    items.push(...got);
    const total = Number((xml.match(/<totalCount>(\d+)</) || [])[1] || 0);
    if (got.length < 1000 || items.length >= total) break;
  }
  const rows = items.map(normalize);
  // 지난 달 자료는 거의 바뀌지 않으므로 7일 보관
  if (env.STATE) await env.STATE.put(cacheKey, JSON.stringify(rows), { expirationTtl: 60 * 60 * 24 * 7 });
  return rows;
}

export async function onRequestGet({ request, env }) {
  if (!env.DATA_GO_KR_KEY) return json({ error: 'DATA_GO_KR_KEY 가 설정되지 않았습니다.' }, 503);
  const url = new URL(request.url);
  const lawd = url.searchParams.get('lawd') || '';
  const months = Math.min(Math.max(Number(url.searchParams.get('months')) || 12, 1), 36);
  if (!/^\d{5}$/.test(lawd)) return json({ error: '시군구 코드는 5자리 숫자입니다 (예: 아산시 44200).' }, 400);
  try {
    const yms = monthsBack(months);
    const all = [];
    for (let i = 0; i < yms.length; i += 6) { // 동시에 6개월씩
      const chunk = await Promise.all(yms.slice(i, i + 6).map((ym) => fetchMonth(env, lawd, ym)));
      all.push(...chunk.flat());
    }
    return json({ lawd, months, rows: all.filter((r) => !r.cancelled) });
  } catch (e) {
    return json({ error: e.message }, 502);
  }
}
