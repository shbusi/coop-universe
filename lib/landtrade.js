// 국토교통부 토지 매매 실거래가 (공공데이터포털) 응답 XML 을 항목 배열로 바꾼다.
// 필드 이름이 버전마다 달라질 수 있어, <item> 의 모든 자식 태그를 그대로 읽은 뒤 후보 이름으로 골라 쓴다.
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();

export function parseItems(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const o = {};
    for (const f of m[1].matchAll(/<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g)) o[f[1]] = decode(f[2]);
    items.push(o);
  }
  return items;
}

export function apiError(xml) {
  const msg = xml.match(/<(?:returnAuthMsg|resultMsg|errMsg)>([^<]*)</);
  const code = xml.match(/<(?:returnReasonCode|resultCode)>([^<]*)</);
  if (!code || ['00', '000'].includes(code[1].trim())) return null;
  return `${msg ? msg[1].trim() : '오류'} (${code[1].trim()})`;
}

const pick = (o, names) => { for (const n of names) if (o[n] != null && o[n] !== '') return o[n]; return null; };
const toNum = (v) => (v == null ? null : Number(String(v).replace(/[^0-9.]/g, '')) || null);

export function normalize(o) {
  const amount = toNum(pick(o, ['dealAmount', '거래금액'])); // 만원
  const area = toNum(pick(o, ['dealArea', '거래면적', 'area'])); // ㎡
  return {
    umd: pick(o, ['umdNm', '법정동']) || '',
    jimok: pick(o, ['jimok', '지목']) || '',
    use: pick(o, ['landUse', '용도지역']) || '',
    jibun: pick(o, ['jibun', '지번']) || '',
    ym: `${pick(o, ['dealYear', '년']) || ''}-${String(pick(o, ['dealMonth', '월']) || '').padStart(2, '0')}`,
    amount, area,
    perPyeong: amount && area ? Math.round(amount / (area / 3.3058)) : null, // 만원/평
    share: /지분/.test(pick(o, ['shareDealingType', '지분거래구분']) || ''),
    cancelled: !!pick(o, ['cdealType', '해제여부']),
  };
}
