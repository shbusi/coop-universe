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

// 포털이 주는 Encoding 키(%2B 등 포함)를 넣어도 이중 인코딩되지 않게 한 번 풀어 둔다
const serviceKey = (k) => { try { return k.includes('%') ? decodeURIComponent(k) : k; } catch { return k; } };

async function fetchMonth(env, lawd, ym) {
  const cacheKey = `lt:${lawd}:${ym}`;
  const cached = env.STATE && (await env.STATE.get(cacheKey));
  if (cached) return JSON.parse(cached);
  const items = [];
  for (let page = 1; page <= 10; page++) {
    const u = new URL(ENDPOINT);
    u.searchParams.set('serviceKey', serviceKey(env.DATA_GO_KR_KEY.trim()));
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
  if (items[0]) rows.sampleKeys = Object.keys(items[0]);
  // 지난 달 자료는 거의 바뀌지 않으므로 7일 보관
  // 필드 인식에 실패한 달은 보관하지 않는다 (파서를 고친 뒤 바로 다시 받도록)
  if (env.STATE && rows.some((r) => r.perPyeong)) await env.STATE.put(cacheKey, JSON.stringify(rows), { expirationTtl: 60 * 60 * 24 * 7 });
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
    let sampleKeys = null;
    for (let i = 0; i < yms.length; i += 6) { // 동시에 6개월씩
      const chunk = await Promise.all(yms.slice(i, i + 6).map((ym) => fetchMonth(env, lawd, ym)));
      for (const rows of chunk) { sampleKeys ||= rows.sampleKeys || null; all.push(...rows); }
    }
    return json({ lawd, months, rows: all.filter((r) => !r.cancelled), sampleKeys });
  } catch (e) {
    return json({ error: e.message }, 502);
  }
}
