// 브이월드(국토교통부 공간정보 오픈플랫폼) 연동. 브이월드는 해외 IP 를 막는 경우가 있어
// 한국에서 접속한 브라우저가 직접 부르고, 실패하면 서버(/api/ops/vworld)를 거쳐 다시 시도한다.
// 응답 필드 이름은 공개된 연동 코드(cadastral-mcp, 실제 키로 검증)에서 확인한 것을 따른다.
let cfg = { vworldKey: null, vworldDomain: null, dataGoKr: false };

export async function loadConfig() {
  try { cfg = await (await fetch('/api/ops/config')).json(); } catch {}
  return cfg;
}
export const config = () => cfg;
export const hasVworld = () => !!cfg.vworldKey;

const asArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);

let directOk = true; // 브라우저 직접 호출이 한 번 막히면 이후로는 서버 경유만 쓴다
async function vw(path, params) {
  const q = new URLSearchParams({ format: 'json', ...params });
  let directErr;
  if (cfg.vworldKey && directOk) {
    try {
      const u = new URL(`https://api.vworld.kr/${path}`);
      q.forEach((v, k) => u.searchParams.set(k, v));
      u.searchParams.set('key', cfg.vworldKey);
      if (cfg.vworldDomain) u.searchParams.set('domain', cfg.vworldDomain);
      const r = await fetch(u);
      if (r.ok) return await r.json();
      directErr = `HTTP ${r.status}`;
    } catch (e) { directErr = e.message; directOk = false; }
  }
  const r = await fetch(`/api/ops/vworld?path=${encodeURIComponent(path)}&${q}`);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `브이월드 호출 실패 (${directErr || r.status})`);
  return body;
}

// ---- 지도 레이어
export function vworldLayers(L) {
  if (!cfg.vworldKey) return null;
  const k = cfg.vworldKey, base = `https://api.vworld.kr/req/wmts/1.0.0/${k}`;
  const attribution = '© 브이월드 (국토교통부)';
  return {
    satellite: L.layerGroup([
      L.tileLayer(`${base}/Satellite/{z}/{y}/{x}.jpeg`, { maxZoom: 19, minZoom: 6, attribution }),
      L.tileLayer(`${base}/Hybrid/{z}/{y}/{x}.png`, { maxZoom: 19, minZoom: 6 }),
    ]),
    base: L.tileLayer(`${base}/Base/{z}/{y}/{x}.png`, { maxZoom: 19, minZoom: 6, attribution }),
    cadastral: L.tileLayer.wms('https://api.vworld.kr/req/wms', {
      layers: 'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun', styles: 'lp_pa_cbnd_bubun_line,lp_pa_cbnd_bonbun_line',
      format: 'image/png', transparent: true, version: '1.3.0', minZoom: 15, maxZoom: 19,
      key: k, ...(cfg.vworldDomain ? { domain: cfg.vworldDomain } : {}), attribution,
    }),
  };
}

// ---- 검색 · 주소 변환
export async function search(query) {
  const res = await vw('req/search', { service: 'search', request: 'search', version: '2.0', crs: 'EPSG:4326',
    size: 10, page: 1, query, type: 'address', category: 'parcel' });
  const items = asArray(res?.response?.result?.items);
  if (items.length) return items.map((it) => ({ title: it.address?.parcel || it.title || query, lat: +it.point?.y, lng: +it.point?.x }));
  const g = await vw('req/address', { service: 'address', request: 'getCoord', version: '2.0', crs: 'EPSG:4326', type: 'PARCEL', address: query });
  const p = g?.response?.result?.point;
  return p ? [{ title: g.response.refined?.text || query, lat: +p.y, lng: +p.x }] : [];
}

// ---- 필지
function centroid(geometry) {
  const polys = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  let x = 0, y = 0, n = 0;
  for (const poly of polys) for (const [px, py] of poly[0]) { x += px; y += py; n++; }
  return n ? { lat: y / n, lng: x / n } : null;
}

export async function parcelAt(lat, lng) {
  const res = await vw('req/data', { service: 'data', request: 'GetFeature', data: 'LP_PA_CBND_BUBUN', crs: 'EPSG:4326',
    geomFilter: `POINT(${lng} ${lat})`, size: 1 });
  const f = res?.response?.result?.featureCollection?.features?.[0];
  if (!f) return null;
  const p = f.properties || {};
  return { pnu: p.pnu, jibun: p.jibun || '', addr: p.addr || '', jiga: Number(p.jiga) || null,
    gosiYear: p.gosi_year || '', geometry: f.geometry, center: centroid(f.geometry) };
}

// 지번 문자열 끝의 지목 약칭 (예: '123-4 답', '산12임' → '답', '임')
export const jimokOf = (jibun) => (String(jibun || '').match(/([가-힣]+)\s*$/) || [])[1] || '';

// 근사 면적 (㎡): 위경도 폴리곤을 평면으로 펴서 신발끈 공식
export function areaOf(geometry) {
  const polys = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  const ring = (r) => {
    const lat0 = (r[0][1] * Math.PI) / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
    let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * kx) * (r[i][1] * ky) - (r[i][0] * kx) * (r[j][1] * ky);
    return Math.abs(a / 2);
  };
  return Math.round(polys.reduce((sum, poly) => sum + ring(poly[0]) - poly.slice(1).reduce((h, r) => h + ring(r), 0), 0));
}

// 화면(사각형) 안의 모든 필지 경계. 브이월드는 한 번에 최대 1000건.
export async function parcelsInBox([x1, y1, x2, y2]) {
  const res = await vw('req/data', { service: 'data', request: 'GetFeature', data: 'LP_PA_CBND_BUBUN', crs: 'EPSG:4326',
    geomFilter: `BOX(${x1},${y1},${x2},${y2})`, size: 1000, page: 1 });
  const status = res?.response?.status;
  if (status && status !== 'OK' && status !== 'NOT_FOUND') throw new Error(res?.response?.error?.text || status);
  const fs = res?.response?.result?.featureCollection?.features || [];
  const total = Number(res?.response?.record?.total) || fs.length;
  return { total, list: fs.filter((f) => f.geometry && f.properties?.pnu).map((f) => {
    const p = f.properties;
    return { pnu: p.pnu, jibun: p.jibun || '', addr: p.addr || '', jiga: Number(p.jiga) || null, jimok: jimokOf(p.jibun),
      geometry: f.geometry, center: centroid(f.geometry), area: areaOf(f.geometry) };
  }) };
}

// 토지소유정보: 소유 구분 · 거주지 · 소유권 변동 · 공유인 수 (소유자 이름은 공개되지 않음)
const pick = (o, ...keys) => { for (const k of keys) if (o[k] != null && o[k] !== '') return o[k]; return null; };
export async function possession(pnu) {
  const res = await vw('ned/data/getPossessionAttr', { pnu, numOfRows: 10, pageNo: 1 });
  const fs = asArray(res?.possessions?.field);
  if (!fs.length) return null;
  const f = fs[0];
  const date = String(pick(f, 'ownshipChgDe', 'ownshipChgDt', 'chgDe') || '');
  return {
    owner: pick(f, 'posesnSeCodeNm') || '',
    nation: pick(f, 'nationInsttSeCodeNm') || '',
    resid: pick(f, 'resdncSeCodeNm', 'residSeCodeNm') || '',
    cause: pick(f, 'ownshipChgCauseCodeNm', 'ownshipChgCauseNm') || '',
    year: /^\d{4}/.test(date) ? +date.slice(0, 4) : null,
    date,
    coOwners: Number(pick(f, 'cnrsPsnCo', 'cnrsPsnCnt')) || null,
    age: pick(f, 'agrdeSeCodeNm') || '',
    jimok: pick(f, 'lndcgrCodeNm') || '',
    area: Number(pick(f, 'lndpclAr')) || null,
    jiga: Number(pick(f, 'pblntfPclnd')) || null,
    rows: fs.length,
    keys: Object.keys(f),
  };
}

// 매도 가능성을 짐작할 만한 공개 정보 신호 (참고용)
export function sellSignals(own, now = new Date().getFullYear()) {
  if (!own) return [];
  const s = [];
  if (/관외|타시|외지/.test(own.resid)) s.push('외지 거주 소유자');
  if (own.coOwners >= 3) s.push(`공유 ${own.coOwners}명`);
  if (own.year && now - own.year >= 20) s.push(`${now - own.year}년째 소유 변동 없음`);
  if (/상속/.test(own.cause)) s.push('상속으로 취득');
  return s;
}

export async function landRegister(pnu) {
  const res = await vw('ned/data/ladfrlList', { pnu, numOfRows: 1, pageNo: 1 });
  const it = asArray(res?.ladfrlVOList?.ladfrlVOList)[0];
  return it ? { dong: it.ldCodeNm || '', jibun: it.mnnmSlno || '', jimok: it.lndcgrCodeNm || '',
    area: Number(it.lndpclAr) || null, owner: it.posesnSeCodeNm || '' } : null;
}

export async function landUses(pnu) {
  const res = await vw('ned/data/getLandUseAttr', { pnu, cnflcAt: 1, numOfRows: 100, pageNo: 1 });
  return [...new Set(asArray(res?.landUses?.field).map((f) => f.prposAreaDstrcCodeNm).filter(Boolean))];
}

export async function landPrice(pnu) {
  const y = new Date().getFullYear();
  for (const year of [y, y - 1, y - 2]) {
    const res = await vw('ned/data/getIndvdLandPriceAttr', { pnu, stdrYear: year, numOfRows: 1, pageNo: 1 }).catch(() => null);
    const f = asArray(res?.indvdLandPrices?.field)[0];
    if (f?.pblntfPclnd) return { year: f.stdrYear || year, perM2: Number(f.pblntfPclnd) };
  }
  return null;
}

// ---- 주변 건물 (브이월드 도로명주소 건물, 없으면 OpenStreetMap)
const boxAround = (lat, lng, m) => {
  const dLat = m / 111320, dLng = m / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
};

export async function buildingsNear(lat, lng, radius = 1000) {
  const [x1, y1, x2, y2] = boxAround(lat, lng, radius);
  if (cfg.vworldKey) {
    const res = await vw('req/data', { service: 'data', request: 'GetFeature', data: 'LT_C_SPBD', crs: 'EPSG:4326',
      geomFilter: `BOX(${x1},${y1},${x2},${y2})`, size: 1000 });
    const fs = res?.response?.result?.featureCollection?.features || [];
    return { source: '브이월드', list: fs.map((f) => ({ ...centroid(f.geometry), name: f.properties?.buld_nm || '', geometry: f.geometry })) };
  }
  const q = `[out:json][timeout:25];way["building"](${y1},${x1},${y2},${x2});out center;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) });
  if (!r.ok) throw new Error(`OpenStreetMap 건물 조회 실패 (${r.status})`);
  const d = await r.json();
  return { source: 'OpenStreetMap', list: d.elements.filter((e) => e.center).map((e) => ({ lat: e.center.lat, lng: e.center.lon, name: e.tags?.name || '' })) };
}

// ---- 판정 도우미
// 토지이용계획 지역·지구 중 양계장 입지에 걸림돌이 될 수 있는 것
export const RED_FLAGS = [
  [/가축사육제한구역/, '가축사육제한구역'], [/상수원보호구역|수변구역|수질보전/, '상수원·수변 규제'],
  [/개발제한구역/, '개발제한구역'], [/군사|비행안전/, '군사시설 관련'], [/문화재|역사문화환경/, '문화재 주변'],
  [/보전산지|공익용산지/, '보전산지'], [/농업진흥구역/, '농업진흥구역 (축사 일부 허용, 확인 필요)'],
];
export const flagsOf = (uses) => RED_FLAGS.filter(([re]) => uses.some((u) => re.test(u))).map(([, label]) => label);

// 가장 가까운 건물까지 거리 → 민가와 거리 점수 제안 (1~5)
export const neighborScore = (m) => (m == null ? null : m >= 1000 ? 5 : m >= 500 ? 4 : m >= 300 ? 3 : m >= 150 ? 2 : 1);

export function pointInGeometry(lat, lng, geometry) {
  const polys = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  const inRing = (ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return polys.some((poly) => inRing(poly[0]) && !poly.slice(1).some(inRing));
}

// ---- 실거래가 (공공데이터포털, 서버 경유)
export async function landTrades(lawd, months) {
  const r = await fetch(`/api/ops/landtrade?lawd=${lawd}&months=${months}`);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
  body.rows.sampleKeys = body.sampleKeys;
  return body.rows;
}

export function median(nums) {
  const a = nums.filter((n) => n != null).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}
