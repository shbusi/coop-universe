import * as geo from './geo.js';
import { ICONS, PILLARS, STATUS, h, pct, hatchStats, roadmapCard, stat, empty, spr, hearts } from '/assets/common.js';

const $ = (id) => document.getElementById(id);
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD (로컬 시간)
const addDays = (d, n) => { const t = new Date(d + 'T00:00'); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv'); };
let S;

// ---- 부지 선정 정의
const CRITERIA = [
  ['price', '가격', '총액과 평당가'],
  ['area', '면적·확장성', '계사·부화실·밭·주차 공간, 나중에 늘릴 여지'],
  ['access', '접근성', '집에서 거리, 진입로 폭, 겨울철 통행'],
  ['neighbor', '민가와 거리', '소음·냄새 민원 위험 (멀수록 높은 점수)'],
  ['utility', '물·전기 여건', '전기 인입 비용, 지하수·상수도'],
  ['terrain', '지형·배수·일조', '침수 이력, 경사, 남향 여부'],
  ['farmland', '농사 겸용', '밭으로 쓸 땅과 토질'],
  ['scenery', '촬영 풍경', '유튜브 배경으로서의 매력'],
];
const CHECKS = [
  ['zone', '가축사육제한구역 아님', '시·군 가축분뇨 조례의 제한 거리 확인'],
  ['road', '맹지 아님', '건축법상 도로에 2m 이상 접하는지'],
  ['build', '축사·창고 건축 가능', '지목·용도지역 확인 (토지이음 토지이용계획)'],
  ['protect', '보호구역 규제 없음', '상수원보호구역, 군사시설 등'],
  ['power', '전기 인입 가능', '가까운 전봇대 거리, 인입 공사비'],
];
const SITE_STATUS = { candidate: '후보', visited: '답사 완료', shortlist: '최종 후보', chosen: '선정', dropped: '제외' };
const PYEONG = 3.3058;
const won = (man) => man == null ? '–' : man >= 10000
  ? `${Math.floor(man / 10000)}억${man % 10000 ? ` ${(man % 10000).toLocaleString()}만` : ''}원` : `${man.toLocaleString()}만원`;
const openSites = new Set(); // 펼쳐 둔 후보지 (다시 그려도 유지)

// ---- 위성지도 (Leaflet)
const ASAN = [36.79, 127.0];
let map, scanLayer, pinLayer, ringLayer, measureLayer, parcelLayer, bldgLayer, trades = null, tradesLawd = '', lastParcel = null, selectedSite = null, pickFor = null, measuring = false, measurePts = [];
const located = () => S.sites.filter((x) => x.lat != null && x.lng != null);
const kakaoLinks = (x) => {
  const name = (x.name || '후보지').replace(/[,/]/g, ' ');
  return [
    h('a', { href: `https://map.kakao.com/link/map/${encodeURIComponent(name)},${x.lat},${x.lng}`, target: '_blank', rel: 'noopener' }, '카카오맵'),
    h('a', { href: `https://map.kakao.com/link/roadview/${x.lat},${x.lng}`, target: '_blank', rel: 'noopener' }, '로드뷰'),
    h('a', { href: `https://www.google.com/maps?q=${x.lat},${x.lng}&t=k`, target: '_blank', rel: 'noopener' }, '구글 위성'),
  ];
};
const fmtDist = (m) => (m >= 1000 ? `${+(m / 1000).toFixed(2)}km` : `${Math.round(m)}m`);

function ensureMap() {
  if (map || !window.L) return;
  map = L.map('site-map', { scrollWheelZoom: false }).setView(ASAN, 11);
  const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services';
  const sat = L.layerGroup([
    L.tileLayer(`${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 18,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' }),
    L.tileLayer(`${esri}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 18 }),
  ]);
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' });
  const vl = geo.vworldLayers(L);
  const bases = vl ? { '브이월드 위성': vl.satellite, '브이월드 지도': vl.base, 'Esri 위성': sat, '일반 지도': osm } : { '위성': sat, '일반 지도': osm };
  (vl ? vl.satellite : sat).addTo(map);
  if (vl) vl.cadastral.addTo(map);
  L.control.layers(bases, vl ? { '지적도 (확대 시)': vl.cadastral } : null, { position: 'topright' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  scanLayer = L.layerGroup().addTo(map);
  ringLayer = L.layerGroup().addTo(map);
  pinLayer = L.layerGroup().addTo(map);
  measureLayer = L.layerGroup().addTo(map);
  parcelLayer = L.layerGroup().addTo(map);
  bldgLayer = L.layerGroup().addTo(map);
  // 페이지 스크롤을 가로채지 않도록, 지도를 한 번 누른 뒤에만 휠 확대
  map.on('focus click', () => map.scrollWheelZoom.enable());
  map.on('blur mouseout', () => map.scrollWheelZoom.disable());
  map.on('click', onMapClick);
  map.on('zoomend', () => drawRings());
  drawSiteMap();
  fitSites();
}

function fitSites() {
  const pts = located().filter((x) => x.status !== 'dropped').map((x) => [x.lat, x.lng]);
  if (pts.length === 1) map.setView(pts[0], 16);
  else if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
}

function onMapClick(e) {
  if (pickFor) {
    const x = S.sites.find((s) => s.id === pickFor);
    setPick(null);
    if (x) { x.lat = +e.latlng.lat.toFixed(6); x.lng = +e.latlng.lng.toFixed(6); selectedSite = x.id; save(); }
  } else if (measuring) {
    measurePts.push(e.latlng);
    drawMeasure();
  } else {
    inspect(e.latlng.lat, e.latlng.lng);
  }
}

// ---- 필지 조사: 지도에서 누른 곳의 필지 · 토지이용계획 · 공시지가 · 주변 건물 · 시세
const pyeong = (m2) => (m2 ? Math.round(m2 / PYEONG) : null);
// 주소에서 읍·면·동 / 리 이름을 뽑는다 (예: '송악면', '동화리')
const placeTokens = (addr) => addr.split(/\s+/).filter((t) => /[읍면동리]$/.test(t) && !/[시군구도]$/.test(t));
const umdOf = (addr) => placeTokens(addr).join(' ');
// 리 → 읍면 → 시군구 전체 순으로 넓혀 가며, 같은 지목 거래가 3건 이상인 범위를 쓴다
const marketFor = (addr, jimok) => {
  if (!trades) return null;
  const pool = trades.filter((t) => !t.share && t.perPyeong);
  const toks = placeTokens(addr).reverse(); // 좁은 지역부터
  const scopes = [...toks.map((tk) => [tk, pool.filter((t) => t.umd.split(/\s+/).includes(tk))]), ['시군구 전체', pool]];
  for (const [label, rows] of scopes) {
    const same = rows.filter((t) => t.jimok === jimok);
    if (same.length >= 3) return { median: geo.median(same.map((t) => t.perPyeong)), n: same.length, scope: `${label} ${jimok}` };
  }
  return pool.length ? { median: geo.median(pool.map((t) => t.perPyeong)), n: pool.length, scope: '시군구 전체 지목' } : null;
};

async function inspect(lat, lng, forSite = null) {
  const box = $('parcel-info');
  box.replaceChildren(h('div', { class: 'card' }, h('p', {}, '필지를 조사하는 중…')));
  parcelLayer.clearLayers(); bldgLayer.clearLayers();
  let parcel = null, reg = null, uses = [], price = null, bl = null;
  const errors = [];
  if (geo.hasVworld()) {
    try { parcel = await geo.parcelAt(lat, lng); } catch (e) { errors.push(`필지: ${e.message}`); }
    if (parcel) {
      L.geoJSON(parcel.geometry, { style: { color: '#fee761', weight: 3, fillColor: '#fee761', fillOpacity: 0.15 } }).addTo(parcelLayer);
      [reg, uses, price] = await Promise.all([
        geo.landRegister(parcel.pnu).catch((e) => (errors.push(`토지대장: ${e.message}`), null)),
        geo.landUses(parcel.pnu).catch((e) => (errors.push(`토지이용계획: ${e.message}`), [])),
        geo.landPrice(parcel.pnu).catch((e) => (errors.push(`공시지가: ${e.message}`), null)),
      ]);
      if (trades === null || tradesLawd !== parcel.pnu.slice(0, 5)) await loadMarket(parcel.pnu.slice(0, 5), 12, true);
    }
  }
  const c = parcel?.center || { lat, lng };
  try { bl = await geo.buildingsNear(c.lat, c.lng, 1000); } catch (e) { errors.push(`주변 건물: ${e.message}`); }
  let nearest = null, n200 = 0, n500 = 0;
  if (bl) {
    const here = L.latLng(c.lat, c.lng);
    for (const b of bl.list) {
      if (b.lat == null || (parcel && geo.pointInGeometry(b.lat, b.lng, parcel.geometry))) continue; // 필지 안 건물은 제외
      const d = here.distanceTo([b.lat, b.lng]);
      if (nearest == null || d < nearest) nearest = d;
      if (d <= 200) n200++;
      if (d <= 500) n500++;
      L.circleMarker([b.lat, b.lng], { radius: 3, color: d <= 200 ? '#e43b44' : d <= 500 ? '#feae34' : '#c0cbdc', weight: 1, fillOpacity: 0.9, interactive: false }).addTo(bldgLayer);
    }
  }
  const flags = geo.flagsOf(uses);
  const area = reg?.area ?? null;
  const jimok = reg?.jimok || '';
  const umd = umdOf(parcel?.addr || '');
  const mk = parcel ? marketFor(parcel.addr || '', jimok) : null;
  lastParcel = parcel && { parcel, reg, uses, flags, price, nearest, n200, n500, bldSource: bl?.source, mk, umd, jimok, area };
  const survey = {
    at: today(), jimok, jiga: price?.perM2 ?? parcel?.jiga ?? null, landUses: uses,
    nearest: nearest == null ? null : Math.round(nearest), bldg200: bl ? n200 : null, bldg500: bl ? n500 : null, source: bl?.source || '',
  };
  const existing = forSite || (parcel && S.sites.find((x) => x.pnu === parcel.pnu));

  const row = (k, v) => h('li', {}, h('span', { class: 'grow muted' }, k), h('b', { class: 'val' }, v));
  box.replaceChildren(h('div', { class: 'card parcel-card' },
    h('h3', {}, spr('sprout'), parcel ? (parcel.addr || parcel.jibun) : `선택한 지점 (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      h('button', { type: 'button', class: 'ghost', style: 'margin-left:auto', 'aria-label': '닫기',
        onclick: () => { box.replaceChildren(); parcelLayer.clearLayers(); bldgLayer.clearLayers(); } }, '✕')),
    !geo.hasVworld() ? h('p', { class: 'warn' }, '브이월드 키가 없어 필지·토지이용계획·공시지가는 조회하지 못했습니다. 주변 건물만 OpenStreetMap 으로 계산했습니다 (농촌은 누락이 많습니다).') : null,
    geo.hasVworld() && !parcel && !errors.length ? h('p', { class: 'warn' }, '이 지점에서 필지를 찾지 못했습니다 (도로·하천일 수 있습니다).') : null,
    flags.length ? h('div', { class: 'checks', style: 'margin:8px 0' }, flags.map((f) => h('span', { class: 'check no', style: 'padding:0 8px' }, `✕ ${f}`))) : null,
    h('ul', { class: 'items' },
      parcel ? row('지번 · PNU', `${parcel.jibun} · ${parcel.pnu}`) : null,
      reg ? row('지목 · 면적', `${jimok} · ${area ? `${area.toLocaleString()}㎡ (${pyeong(area).toLocaleString()}평)` : '–'}`) : null,
      reg?.owner ? row('소유 구분', reg.owner) : null,
      survey.jiga ? row(`공시지가 ${price?.year || parcel?.gosiYear || ''}`, `㎡당 ${survey.jiga.toLocaleString()}원${area ? ` · 총 ${won(Math.round((survey.jiga * area) / 10000))}` : ''}`) : null,
      mk ? row(`실거래 시세 (${mk.scope}, ${mk.n}건)`, `평당 ${won(mk.median)}${area ? ` · 이 필지 환산 ${won(mk.median * pyeong(area))}` : ''}`) : null,
      bl ? row(`주변 건물 (${bl.source})`, nearest == null ? '1km 안에 없음' : `가장 가까운 ${fmtDist(nearest)} · 200m 안 ${n200}동 · 500m 안 ${n500}동`) : null,
      uses.length ? h('li', {}, h('span', { class: 'grow' }, h('span', { class: 'muted' }, '토지이용계획 (지역·지구)'),
        h('div', { class: 'uses' }, uses.map((u) => h('span', { class: `chip${geo.flagsOf([u]).length ? ' bad' : ''}` }, u))))) : null),
    errors.length ? h('p', { class: 'warn' }, errors.join(' / ')) : null,
    h('p', { class: 'muted' }, '참고용 자동 조회입니다. 가축사육제한 거리는 시·군 조례 기준이라 토지이용계획에 안 나올 수 있으니 시청에 꼭 확인하세요. 건물 점은 빨강 200m · 주황 500m 이내입니다.'),
    h('div', { class: 'cta-row' },
      existing
        ? h('button', { type: 'button', onclick: () => applySurvey(existing, survey) }, `'${existing.name}'에 조사 결과 반영`)
        : h('button', { type: 'button', class: 'accent btn', onclick: () => addFromParcel(survey, c) }, '+ 후보지로 추가'),
      h('span', { class: 'links' }, kakaoLinks({ name: parcel?.jibun || '조사 지점', lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) })))));
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- 화면 필지 요약: 보이는 범위의 모든 필지를 받아 지목 · 소유 · 규제 · 매도 신호로 색칠하고 표로 정리
const SCAN_MIN_ZOOM = 16, SCAN_MAX_DETAIL = 400;
const SKIP_JIMOK = /^(도|구|천|제|철|유|수)$/; // 도로 · 구거 · 하천 · 제방 · 철도 · 유지 · 수도용지는 상세 조회 생략
const JIMOK_COLORS = [[/^전$/, '#feae34', '전 (밭)'], [/^답$/, '#63c74d', '답 (논)'], [/^임$/, '#2ce8f5', '임야'], [/^대$/, '#e43b44', '대지'],
  [/^(목|축)$/, '#f6757a', '목장 · 축사'], [/^과$/, '#b55088', '과수원'], [/^(창|장|잡|주|공|학|종|사)$/, '#c0cbdc', '창고 · 공장 · 잡종지 등'],
  [/^(도|구|천|제|철|유|수)$/, '#5a6988', '도로 · 하천 · 수로']];
const OWNER_COLORS = [[/개인/, '#feae34', '개인'], [/법인|회사/, '#5b6ee1', '법인'], [/국유|국가/, '#e43b44', '국유지'],
  [/시|군|도유|구유|지자체|공유지/, '#b55088', '시 · 군 · 도 소유'], [/종중|문중/, '#63c74d', '종중'], [/./, '#c0cbdc', '기타 단체']];
const scanCache = new Map(); // pnu → { own, uses, flags, signals, err }
let scan = null, scanToken = 0;

const colorBy = (table, v) => (table.find(([re]) => re.test(v)) || [null, '#ffffff'])[1];
function scanColor(p) {
  const mode = $('scan-mode').value, d = scanCache.get(p.pnu);
  if (mode === 'jimok') return colorBy(JIMOK_COLORS, p.jimok);
  if (!d) return SKIP_JIMOK.test(p.jimok) ? '#5a6988' : '#ffffff';
  if (mode === 'owner') return d.own?.owner ? colorBy(OWNER_COLORS, d.own.owner) : '#ffffff';
  if (mode === 'reg') return d.uses ? (d.flags.length ? '#e43b44' : '#63c74d') : '#ffffff';
  return d.signals.length >= 2 ? '#e43b44' : d.signals.length ? '#feae34' : '#5a6988';
}
const scanLegend = () => {
  const mode = $('scan-mode').value;
  const items = mode === 'jimok' ? JIMOK_COLORS.map(([, c, l]) => [c, l])
    : mode === 'owner' ? OWNER_COLORS.map(([, c, l]) => [c, l])
    : mode === 'reg' ? [['#e43b44', '입지 걸림돌 있음'], ['#63c74d', '걸림돌 없음']]
    : [['#e43b44', '신호 2개 이상'], ['#feae34', '신호 1개'], ['#5a6988', '신호 없음']];
  return h('div', { class: 'legend' }, [...items, ['#ffffff', '조회 전 · 정보 없음']].map(([c, l]) => h('span', {}, h('i', { style: `background:${c}` }), l)));
};

function parcelTip(p) {
  const d = scanCache.get(p.pnu);
  const lines = [`<b>${esc(p.jibun)}</b> · ${(p.area / PYEONG).toFixed(0)}평`];
  if (d?.own) lines.push(`소유: ${esc([d.own.owner, d.own.resid, d.own.coOwners > 1 ? `공유 ${d.own.coOwners}명` : ''].filter(Boolean).join(' · '))}`);
  if (d?.own?.cause || d?.own?.year) lines.push(`변동: ${esc([d.own.cause, d.own.year].filter(Boolean).join(' '))}`);
  if (d?.flags?.length) lines.push(`<span style="color:#e43b44">✕ ${esc(d.flags.join(', '))}</span>`);
  if (d?.signals?.length) lines.push(`신호: ${esc(d.signals.join(', '))}`);
  if (p.jiga) lines.push(`공시지가 ㎡당 ${p.jiga.toLocaleString()}원`);
  return lines.join('<br>');
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function drawScan() {
  if (!scan) return;
  scanLayer.clearLayers();
  for (const p of scan.list) {
    const color = scanColor(p);
    const poly = L.geoJSON(p.geometry, { style: { color, weight: 2, fillColor: color, fillOpacity: 0.42 } });
    poly.bindTooltip(() => parcelTip(p), { sticky: true });
    poly.on('click', (e) => { L.DomEvent.stop(e); if (pickFor || measuring) onMapClick(e); else inspect(p.center.lat, p.center.lng); });
    poly.addTo(scanLayer);
  }
}

async function scanView() {
  ensureMap();
  const box = $('scan-info'), token = ++scanToken;
  if (!geo.hasVworld()) { box.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'warn' }, '필지 요약은 브이월드 키가 필요합니다.'))); return; }
  if (map.getZoom() < SCAN_MIN_ZOOM) {
    box.replaceChildren(h('div', { class: 'card scan-card' }, h('p', {}, `지도를 더 확대해 주세요 (지금 ${map.getZoom()}, ${SCAN_MIN_ZOOM} 이상). 한 화면에 필지가 너무 많으면 조회가 오래 걸립니다.`)));
    return;
  }
  const b = map.getBounds();
  box.replaceChildren(h('div', { class: 'card scan-card' }, h('p', {}, '화면 안 필지 경계를 받는 중…')));
  let res;
  try { res = await geo.parcelsInBox([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]); }
  catch (e) { box.replaceChildren(h('div', { class: 'card scan-card' }, h('p', { class: 'warn' }, `필지 경계 조회 실패: ${e.message}`))); return; }
  if (token !== scanToken) return;
  scan = { ...res, bounds: b };
  drawScan();
  const todo = res.list.filter((p) => !SKIP_JIMOK.test(p.jimok) && !scanCache.has(p.pnu)).slice(0, SCAN_MAX_DETAIL);
  scan.skipped = res.list.filter((p) => !SKIP_JIMOK.test(p.jimok)).length - Math.min(SCAN_MAX_DETAIL, res.list.filter((p) => !SKIP_JIMOK.test(p.jimok)).length);
  let done = 0, last = 0;
  renderScan(`소유 · 규제 정보 받는 중… 0 / ${todo.length}`);
  const worker = async () => {
    while (todo.length && token === scanToken) {
      const p = todo.shift();
      const [own, uses] = await Promise.all([
        geo.possession(p.pnu).catch((e) => ({ err: e.message })),
        geo.landUses(p.pnu).catch(() => null),
      ]);
      const o = own?.err ? null : own;
      scanCache.set(p.pnu, { own: o, uses, flags: uses ? geo.flagsOf(uses) : [], signals: geo.sellSignals(o), err: own?.err });
      done++;
      if (Date.now() - last > 400) { last = Date.now(); drawScan(); renderScan(`소유 · 규제 정보 받는 중… ${done} / ${done + todo.length}`); }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (token !== scanToken) return;
  drawScan();
  renderScan();
}

function renderScan(progress = '') {
  if (!scan) return;
  const rows = scan.list.map((p) => ({ p, d: scanCache.get(p.pnu) }));
  const land = rows.filter(({ p }) => !SKIP_JIMOK.test(p.jimok));
  const sum = (arr) => arr.reduce((a, { p }) => a + p.area, 0);
  const group = (keyFn) => {
    const m = new Map();
    for (const r of land) { const k = keyFn(r) || '정보 없음'; const g = m.get(k) || { n: 0, area: 0 }; g.n++; g.area += r.p.area; m.set(k, g); }
    return [...m].sort((a, b) => b[1].area - a[1].area);
  };
  const groupList = (title, entries) => h('div', { class: 'scan-group' }, h('b', {}, title),
    h('ul', {}, entries.slice(0, 8).map(([k, g]) => h('li', {}, h('span', { class: 'grow' }, k), h('span', { class: 'muted' }, `${g.n}필지 · ${Math.round(g.area / PYEONG).toLocaleString()}평`)))));
  const flagged = land.filter(({ d }) => d?.flags.length);
  const signaled = land.filter(({ d }) => d?.signals.length);
  const errs = land.filter(({ d }) => d?.err);
  const sample = land.find(({ d }) => d?.own)?.d.own;
  const sorted = [...land].sort((a, b) => (b.d?.signals.length || 0) - (a.d?.signals.length || 0) || b.p.area - a.p.area);
  const yearNow = new Date().getFullYear();
  $('scan-info').replaceChildren(h('div', { class: 'card scan-card' },
    h('h3', {}, spr('sprout'), `화면 필지 요약 — ${scan.list.length}필지`, scan.total > scan.list.length ? h('span', { class: 'muted' }, ` (전체 ${scan.total} 중)`) : null,
      h('button', { type: 'button', class: 'ghost', style: 'margin-left:auto', 'aria-label': '닫기',
        onclick: () => { scanToken++; scan = null; scanLayer.clearLayers(); $('scan-info').replaceChildren(); } }, '✕')),
    progress ? h('p', {}, progress) : null,
    scanLegend(),
    h('div', { class: 'scan-stats' },
      stat(`${Math.round(sum(land) / PYEONG).toLocaleString()}평`, '땅 면적 합계'),
      stat(`${flagged.length}`, '걸림돌 있는 필지'),
      stat(`${signaled.length}`, '매도 신호 있는 필지')),
    h('div', { class: 'scan-groups' },
      groupList('지목', group(({ p }) => p.jimok)),
      groupList('소유 구분', group(({ d }) => d?.own?.owner)),
      groupList('소유자 거주지', group(({ d }) => d?.own?.resid)),
      groupList('토지이용 걸림돌', (() => { const m = new Map(); for (const r of flagged) for (const f of r.d.flags) { const g = m.get(f) || { n: 0, area: 0 }; g.n++; g.area += r.p.area; m.set(f, g); } return [...m]; })())),
    scan.skipped > 0 ? h('p', { class: 'muted' }, `필지가 많아 ${scan.skipped}개는 소유 · 규제 조회를 생략했습니다. 더 확대해서 다시 요약하세요.`) : null,
    errs.length ? h('p', { class: 'warn' }, `소유정보 조회 실패 ${errs.length}건: ${errs[0].d.err} (브이월드 인증키의 활용 API에 '토지소유정보'가 있는지 확인)`) : null,
    sample && !sample.resid && !sample.year ? h('p', { class: 'muted' }, `소유정보 응답 항목: ${sample.keys.join(', ')}`) : null,
    h('div', { class: 'table-wrap' }, h('table', { class: 'cmp scan-table' },
      h('thead', {}, h('tr', {}, ['지번', '지목', '면적', '공시지가 ㎡', '소유', '소유권 변동', '걸림돌', '매도 신호'].map((t) => h('th', {}, t)))),
      h('tbody', {}, sorted.slice(0, 300).map(({ p, d }) => h('tr', {
        tabindex: 0, class: 'scan-row',
        onclick: () => { map.fitBounds(L.geoJSON(p.geometry).getBounds(), { maxZoom: 18 }); inspect(p.center.lat, p.center.lng); },
        onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } },
        h('th', {}, p.jibun),
        h('td', {}, h('i', { class: 'sw', style: `background:${colorBy(JIMOK_COLORS, p.jimok)}` }), p.jimok || '–'),
        h('td', {}, `${Math.round(p.area / PYEONG).toLocaleString()}평`),
        h('td', {}, p.jiga ? p.jiga.toLocaleString() : '–'),
        h('td', {}, d ? [d.own?.owner, d.own?.resid, d.own?.coOwners > 1 ? `공유 ${d.own.coOwners}` : ''].filter(Boolean).join(' · ') || '–' : '…'),
        h('td', {}, d?.own ? [d.own.cause, d.own.year ? `${d.own.year} (${yearNow - d.own.year}년 전)` : ''].filter(Boolean).join(' ') || '–' : '…'),
        h('td', { class: d?.flags.length ? 'bad' : '' }, d ? d.flags.join(', ') || '없음' : '…'),
        h('td', {}, d ? d.signals.join(', ') || '–' : '…')))))),
    h('p', { class: 'muted' }, '소유자 이름은 공개 정보가 아닙니다. 매도 신호는 공개 속성으로 짐작한 참고용이며, 실제 매입 문의는 공인중개사나 농지은행을 통하세요. 행을 누르면 그 필지를 상세 조사합니다.')));
}

function applySurvey(x, survey) {
  x.survey = survey;
  if (lastParcel?.parcel && !x.pnu) x.pnu = lastParcel.parcel.pnu;
  if (lastParcel?.area && !x.area) x.area = Math.round(lastParcel.area);
  const f = geo.flagsOf(survey.landUses);
  if (f.includes('가축사육제한구역')) x.checks.zone = 'no';
  if (f.some((v) => /상수원|개발제한|군사|문화재|보전산지/.test(v))) x.checks.protect = 'no';
  if (x.scores.neighbor == null) x.scores.neighbor = geo.neighborScore(survey.nearest);
  selectedSite = x.id;
  save();
}

function addFromParcel(survey, c) {
  const lp = lastParcel;
  const x = { id: newId(), name: lp?.parcel?.jibun ? `${lp.umd} ${lp.reg?.jibun || lp.parcel.jibun}`.trim() : `조사 지점 ${S.sites.length + 1}`,
    address: lp?.parcel?.addr || '', area: lp?.area ? Math.round(lp.area) : null,
    price: null, note: '', status: 'candidate', lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6), pnu: lp?.parcel?.pnu || '', survey: null,
    scores: Object.fromEntries(CRITERIA.map(([k]) => [k, null])), checks: Object.fromEntries(CHECKS.map(([k]) => [k, null])) };
  S.sites.push(x);
  openSites.add(x.id);
  applySurvey(x, survey);
  $('parcel-info').replaceChildren();
}

// ---- 실거래 시세
async function loadMarket(lawd, months, quiet = false) {
  const out = $('market-out');
  if (!geo.config().dataGoKr) {
    if (!quiet) out.replaceChildren(h('p', { class: 'warn' }, '공공데이터포털 키(DATA_GO_KR_KEY)가 설정되지 않아 실거래가를 불러올 수 없습니다.'));
    return;
  }
  out.replaceChildren(h('p', {}, `${lawd} 실거래가를 불러오는 중… (처음엔 몇 초 걸립니다)`));
  try {
    trades = await geo.landTrades(lawd, months);
    tradesLawd = lawd;
    document.querySelector('#f-market [name=lawd]').value = lawd;
    renderMarket();
  } catch (e) {
    trades = []; tradesLawd = lawd;
    out.replaceChildren(h('p', { class: 'warn' }, `불러오기 실패: ${e.message}`));
  }
}

function renderMarket() {
  if (!trades) return;
  const sel = document.querySelector('#f-market [name=jimok]');
  const jimoks = [...new Set(trades.map((t) => t.jimok).filter(Boolean))].sort();
  const cur = sel.value;
  sel.replaceChildren(h('option', { value: '' }, '모든 지목'), ...jimoks.map((j) => h('option', { value: j, selected: j === cur }, j)));
  const rows = trades.filter((t) => !t.share && t.perPyeong && (!sel.value || t.jimok === sel.value));
  const groups = {};
  for (const t of rows) (groups[`${t.umd}|${t.jimok}`] ||= []).push(t.perPyeong);
  const list = Object.entries(groups).map(([k, v]) => ({ k, n: v.length, med: geo.median(v), min: Math.min(...v), max: Math.max(...v) }))
    .sort((a, b) => b.n - a.n).slice(0, 40);
  const unparsed = trades.length && !trades.some((t) => t.perPyeong);
  $('market-out').replaceChildren(
    unparsed ? h('p', { class: 'warn' }, `거래 ${trades.length}건을 받았지만 금액·면적 필드를 인식하지 못했습니다. 받은 필드: ${(trades.sampleKeys || []).join(', ')}`) : null,
    h('p', { class: 'muted' }, `${tradesLawd} · 거래 ${trades.length}건 (지분 거래 제외 ${rows.length}건) · 단위: 평당`),
    list.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'cmp' },
      h('thead', {}, h('tr', {}, ['읍·면·동', '지목', '건수', '중간값', '최저', '최고'].map((t) => h('th', {}, t)))),
      h('tbody', {}, list.map((g) => { const [u, j] = g.k.split('|');
        return h('tr', {}, h('th', {}, u || '–'), h('td', {}, j || '–'), h('td', {}, g.n), h('td', { class: 'best' }, won(g.med)), h('td', {}, won(g.min)), h('td', {}, won(g.max))); }))))
      : h('p', {}, '조건에 맞는 거래가 없습니다.'));
}

function setPick(id) {
  pickFor = id;
  const x = S.sites.find((s) => s.id === id);
  $('pick-banner').hidden = !x;
  $('site-map').classList.toggle('picking', !!x);
  if (x) {
    if (measuring) toggleMeasure();
    $('pick-banner').replaceChildren(h('b', {}, `지도를 클릭하면 '${x.name}' 위치로 저장합니다.`),
      h('button', { type: 'button', class: 'outline btn sm', onclick: () => setPick(null) }, '취소'));
    $('site-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function toggleMeasure() {
  measuring = !measuring;
  measurePts = [];
  $('map-measure').textContent = measuring ? '거리 재기 끝내기' : '거리 재기';
  $('site-map').classList.toggle('picking', measuring);
  drawMeasure();
}

function drawMeasure() {
  measureLayer.clearLayers();
  if (!measuring) { $('measure-out').textContent = ''; return; }
  let total = 0;
  measurePts.forEach((p, i) => {
    if (i) total += measurePts[i - 1].distanceTo(p);
    L.circleMarker(p, { radius: 4, color: '#fee761', weight: 2, fillOpacity: 1 }).addTo(measureLayer);
  });
  if (measurePts.length > 1) L.polyline(measurePts, { color: '#fee761', weight: 3, dashArray: '6 6' }).addTo(measureLayer);
  $('measure-out').textContent = measurePts.length < 2 ? '지도에서 두 점 이상을 찍으세요' : `총 ${fmtDist(total)}`;
}

function drawSiteMap() {
  if (!map) return;
  pinLayer.clearLayers();
  ringLayer.clearLayers();
  const ranked = sortedSites();
  for (const x of located()) {
    const rank = ranked.indexOf(x) + 1, fail = siteFails(x).length > 0, sc = siteScore(x).pct;
    const icon = L.divIcon({ className: '', iconSize: [40, 34], iconAnchor: [20, 34], popupAnchor: [0, -30],
      html: `<span class="pin st-${x.status}${fail ? ' fail' : ''}${x.id === selectedSite ? ' sel' : ''}">${x.status === 'chosen' ? '★' : `#${rank}`}</span>` });
    L.marker([x.lat, x.lng], { icon, draggable: true, title: x.name, autoPan: true })
      .bindTooltip(h('span', {}, x.name), { direction: 'top', offset: [0, -30] })
      .bindPopup(h('div', { class: 'map-pop' }, h('b', {}, x.name),
        h('div', {}, sc == null ? '평가 전' : `${sc}점`, fail ? h('span', { style: 'color:var(--danger)' }, ` · 필수 조건 불가 ${siteFails(x).length}`) : null),
        h('div', { class: 'links' }, kakaoLinks(x))))
      .on('click', (e) => {
        if (measuring || pickFor) { e.target.closePopup(); onMapClick(e); return; } // 거리 재기 중에는 핀 위치도 점으로 쓴다
        selectedSite = x.id; drawRings();
      })
      .on('dragend', (e) => { const p = e.target.getLatLng(); x.lat = +p.lat.toFixed(6); x.lng = +p.lng.toFixed(6); selectedSite = x.id; save(); })
      .addTo(pinLayer);
  }
  drawRings();
}

function drawRings() {
  ringLayer.clearLayers();
  const x = S.sites.find((s) => s.id === selectedSite && s.lat != null);
  if (!x || !$('map-rings').checked) return;
  for (const [r, c] of [[200, '#e43b44'], [500, '#feae34'], [1000, '#fee761']]) {
    L.circle([x.lat, x.lng], { radius: r, color: c, weight: 2, dashArray: '4 6', fill: false, interactive: false }).addTo(ringLayer);
    // 라벨은 원의 아래쪽 끝에 두고, 화면에서 원이 작아 겹칠 때는 생략한다
    const south = [x.lat - r / 111320, x.lng];
    const px = map.latLngToContainerPoint(south).y - map.latLngToContainerPoint([x.lat, x.lng]).y;
    if (px < 36) continue;
    L.marker(south, { interactive: false,
      icon: L.divIcon({ className: '', iconSize: [48, 16], iconAnchor: [24, -2], html: `<span class="ring-label" style="color:${c}">${fmtDist(r)}</span>` }) }).addTo(ringLayer);
  }
}

function siteScore(site) {
  let got = 0, max = 0, rated = 0;
  for (const [k] of CRITERIA) {
    const w = S.siteWeights[k], v = site.scores[k];
    if (v == null || !w) continue;
    got += w * v; max += w * 5; rated++;
  }
  return { pct: max ? Math.round((got / max) * 100) : null, rated };
}
const siteFails = (site) => CHECKS.filter(([k]) => site.checks[k] === 'no');
const siteRank = (site) => (site.status === 'chosen' ? -1 : site.status === 'dropped' ? 2 : siteFails(site).length ? 1 : 0);
const sortedSites = () => [...S.sites].sort((a, b) => siteRank(a) - siteRank(b) || (siteScore(b).pct ?? -1) - (siteScore(a).pct ?? -1));

async function api(method, body) {
  const res = await fetch('/api/ops/state', {
    method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body),
  });
  if (res.status === 401) { location.href = '/login'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
  return res.json();
}

// 저장은 순서대로 하나씩 보낸다. 빠르게 연달아 고쳐도 늦게 도착한 옛 응답이 최신 상태를 덮어쓰지 않는다.
let queue = Promise.resolve();
function save() {
  render();
  $('save-status').textContent = '저장 중…';
  const snapshot = JSON.stringify(S);
  queue = queue.then(async () => {
    try { await api('PUT', JSON.parse(snapshot)); $('save-status').textContent = '저장됨'; }
    catch (e) { $('save-status').textContent = `저장 실패: ${e.message}`; $('save-status').classList.add('fail'); return; }
    $('save-status').classList.remove('fail');
  });
}

const pubToggle = (item) => h('label', { class: 'pub' },
  h('input', { type: 'checkbox', checked: item.public, onchange: (e) => { item.public = e.target.checked; save(); } }), '공개');
const del = (list, item) => h('button', { class: 'ghost', title: '삭제', 'aria-label': '삭제',
  onclick: () => { if (confirm('삭제할까요?')) { S[list] = S[list].filter((x) => x !== item); save(); } } }, '✕');
const pillarChip = (p) => h('span', { class: 'chip', style: `--c:var(--${p})` }, PILLARS[p]);
const byDateDesc = (key) => (a, b) => b[key].localeCompare(a[key]);

function renderDash() {
  const hs = hatchStats(S.batches);
  const pending = S.batches.filter((b) => b.hatched == null && b.setDate)
    .map((b) => ({ ...b, due: addDays(b.setDate, 21) })).sort((a, b) => a.due.localeCompare(b.due));
  const latest = [...S.reviews].sort(byDateDesc('month'))[0];
  const doing = S.roadmap.filter((r) => r.status === 'doing');
  const done = S.roadmap.filter((r) => r.status === 'done').length;

  const top = sortedSites().find((x) => x.status !== 'dropped');
  const siteCardDash = h('div', { class: 'card' }, h('h3', {}, spr('coop'), '부지 선정'),
    top ? [h('div', {}, h('b', {}, top.name), ' ', h('span', { class: 'chip' }, SITE_STATUS[top.status])),
      h('div', { class: 'muted' }, `현재 1순위 · ${siteScore(top).pct ?? '–'}점 · 후보 ${S.sites.filter((x) => x.status !== 'dropped').length}곳`),
      siteFails(top).length ? h('div', { style: 'color:var(--danger)' }, `필수 조건 불가 ${siteFails(top).length}개`) : null]
      : h('p', {}, '아직 후보지가 없습니다.'));
  $('dash').replaceChildren(siteCardDash,
    stat(`${pct(done, S.roadmap.length)}%`, `로드맵 진행 (${done}/${S.roadmap.length})`, 'sprout'),
    stat(hs.set ? `${hs.rate}%` : '–', `누적 부화율 (${hs.hatched}/${hs.set})`, 'chick'),
    stat(S.logs.filter((l) => l.date.slice(0, 7) === today().slice(0, 7)).length, '이번 달 일지', 'egg'),
    h('div', { class: 'card' }, h('h3', {}, spr('egg'), '부화 대기 중'),
      pending.length ? h('ul', { class: 'items' }, pending.map((b) =>
        h('li', {}, h('span', { class: 'grow' }, `${b.breed} ${b.eggsSet ?? '?'}개`), h('span', { class: 'date' }, `예정 ${b.due}`))))
        : h('p', {}, '진행 중인 배치가 없습니다.')),
    h('div', { class: 'card' }, h('h3', {}, spr('pad'), '지금 진행 중'),
      doing.length ? h('ul', { class: 'items' }, doing.map((r) => h('li', {}, pillarChip(r.pillar), h('span', { class: 'grow' }, r.title))))
        : h('p', {}, '진행 중으로 표시한 항목이 없습니다.')),
    h('div', { class: 'card' }, h('h3', {}, spr('hen'), latest ? `최근 평가 · ${latest.month}` : '최근 평가'),
      latest ? h('ul', { class: 'items' }, Object.keys(PILLARS).map((p) =>
        h('li', {}, spr(ICONS[p]), h('span', { class: 'grow' }, PILLARS[p]), hearts(latest.scores[p]))))
        : h('p', {}, '아직 월간 평가가 없습니다.')),
  );
}

function renderSites() {
  const sites = sortedSites();
  if (!sites.length) {
    $('sites').replaceChildren(h('div', { class: 'card empty-card' }, spr('coop'),
      h('p', {}, '아직 후보지가 없습니다. 위에서 첫 후보지를 추가하세요.'),
      h('p', { class: 'muted' }, '답사하면서 아래 필수 조건부터 확인하고, 기준별로 하트 1~5개를 매기면 자동으로 순위가 나옵니다.')));
    $('site-compare').replaceChildren();
  } else {
    $('sites').replaceChildren(...sites.map((x, i) => siteCard(x, i + 1)));
    renderCompare(sites.filter((x) => x.status !== 'dropped'));
  }
  drawSiteMap();
  $('weights').replaceChildren(h('ul', { class: 'items' }, CRITERIA.map(([k, label, hint]) => h('li', {},
    h('span', { class: 'grow' }, h('b', {}, label), h('div', { class: 'muted' }, hint)),
    h('input', { type: 'number', min: 0, max: 5, value: S.siteWeights[k], 'aria-label': `${label} 가중치`, style: 'width:72px',
      onchange: (e) => { S.siteWeights[k] = Math.max(0, Math.min(5, +e.target.value || 0)); save(); } })))));
}

function siteCard(x, rank) {
  const sc = siteScore(x), fails = siteFails(x);
  const py = x.area ? Math.round(x.area / PYEONG) : null;
  const set = (key, val) => { x[key] = val; save(); };
  const field = (key, label, type = 'text', extra = {}) => h('label', { class: 'field' }, h('span', { class: 'muted' }, label),
    h('input', { type, value: x[key] ?? '', ...extra,
      onchange: (e) => set(key, type === 'number' ? (e.target.value === '' ? null : Math.max(0, +e.target.value)) : e.target.value) }));

  return h('div', { class: `card site ${x.status}${fails.length ? ' fail' : ''}` },
    h('div', { class: 'site-head' },
      h('span', { class: 'rank' }, x.status === 'chosen' ? '★' : `#${rank}`),
      h('span', { class: 'grow' }, h('b', { class: 'site-name' }, x.name || '(이름 없음)'),
        h('div', { class: 'muted' }, [x.address || '주소 미입력',
          x.area ? `${x.area.toLocaleString()}㎡ (${py.toLocaleString()}평)` : null,
          x.price != null ? won(x.price) : null,
          x.price && py ? `평당 ${won(Math.round(x.price / py))}` : null,
          x.lat == null ? '📍위치 미지정' : null].filter(Boolean).join(' · '))),
      h('select', { 'aria-label': '상태', onchange: (e) => set('status', e.target.value) },
        Object.entries(SITE_STATUS).map(([v, l]) => h('option', { value: v, selected: x.status === v }, l))),
      del('sites', x)),
    h('div', { class: 'site-score' },
      h('div', { class: 'bar grow' }, h('b', { style: `width:${sc.pct ?? 0}%;--c:${fails.length ? 'var(--danger)' : 'var(--ok)'}` })),
      h('b', { class: 'score-num' }, sc.pct == null ? '–' : `${sc.pct}점`),
      h('span', { class: 'muted' }, `${sc.rated}/${CRITERIA.length} 평가`)),
    x.survey ? h('div', { class: 'survey muted' }, '조사 ', x.survey.at, ' · ',
      [x.survey.jimok, x.survey.nearest != null ? `가장 가까운 건물 ${fmtDist(x.survey.nearest)}` : null,
        x.survey.bldg500 != null ? `500m 안 ${x.survey.bldg500}동` : null,
        x.survey.jiga ? `공시지가 ㎡당 ${x.survey.jiga.toLocaleString()}원` : null].filter(Boolean).join(' · '),
      geo.flagsOf(x.survey.landUses).map((f) => h('span', { class: 'chip bad' }, f))) : null,
    h('div', { class: 'checks' }, CHECKS.map(([k, label, hint]) => {
      const v = x.checks[k];
      return h('button', { class: `check ${v || 'unk'}`, title: `${hint}\n누를 때마다: 미확인 → 통과 → 불가`,
        onclick: () => { x.checks[k] = v == null ? 'ok' : v === 'ok' ? 'no' : null; save(); } },
        v === 'ok' ? '○' : v === 'no' ? '✕' : '?', ' ', label);
    })),
    h('details', { open: openSites.has(x.id), ontoggle: (e) => { e.target.open ? openSites.add(x.id) : openSites.delete(x.id); } },
      h('summary', {}, '평가 입력 · 정보 수정'),
      h('div', { class: 'site-fields' },
        field('name', '이름'), field('address', '주소 / 지번'),
        field('area', '면적 ㎡', 'number', { min: 0 }), field('price', '가격 (만원)', 'number', { min: 0 })),
      h('div', { class: 'site-loc' },
        h('label', { class: 'field grow' }, h('span', { class: 'muted' }, '좌표 (위도, 경도) — 카카오맵 등에서 복사해 붙여넣기 가능'),
          h('input', { value: x.lat != null ? `${x.lat}, ${x.lng}` : '', placeholder: '예: 36.7898, 127.0018',
            onchange: (e) => {
              const m = e.target.value.match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/);
              if (!e.target.value.trim()) { x.lat = x.lng = null; save(); return; }
              if (!m) { e.target.setCustomValidity('위도, 경도 형식으로 입력하세요'); e.target.reportValidity(); return; }
              let [a, b] = [+m[1], +m[2]];
              if (Math.abs(a) > 90) [a, b] = [b, a]; // 경도, 위도 순으로 붙여넣은 경우
              x.lat = a; x.lng = b; selectedSite = x.id; save();
              if (map) map.setView([a, b], 16);
            } })),
        h('button', { type: 'button', class: 'outline btn sm', onclick: () => { ensureMap(); setPick(x.id); } }, '지도에서 위치 찍기'),
        x.lat != null ? h('button', { type: 'button', class: 'outline btn sm',
          onclick: () => { selectedSite = x.id; drawSiteMap(); map.setView([x.lat, x.lng], 16); $('site-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, '지도에서 보기') : null),
      x.lat != null ? h('div', { class: 'links muted' }, '바로가기: ', kakaoLinks(x),
        h('button', { type: 'button', class: 'outline btn sm', onclick: () => { ensureMap(); map.setView([x.lat, x.lng], 17); inspect(x.lat, x.lng, x); } }, '필지 조사')) : null,
      h('ul', { class: 'items' }, CRITERIA.map(([k, label, hint]) => h('li', {},
        h('span', { class: 'grow' }, h('b', {}, label), S.siteWeights[k] ? h('span', { class: 'muted' }, ` ×${S.siteWeights[k]}`) : h('span', { class: 'muted' }, ' (제외됨)'),
          h('div', { class: 'muted' }, hint)),
        h('span', { class: 'heart-pick', role: 'group', 'aria-label': `${label} 점수` }, [1, 2, 3, 4, 5].map((n) =>
          h('button', { class: 'heart-btn', title: `${n}점`, 'aria-label': `${n}점`, 'aria-pressed': String(x.scores[k] === n),
            onclick: () => { x.scores[k] = x.scores[k] === n ? null : n; save(); } },
            spr(x.scores[k] != null && n <= x.scores[k] ? 'heart' : 'heart-empty'))))))),
      h('label', { class: 'field' }, h('span', { class: 'muted' }, '답사 메모'),
        h('textarea', { rows: 3, maxlength: 4000, onchange: (e) => set('note', e.target.value) }, x.note))));
}

function renderCompare(sites) {
  if (sites.length < 2) { $('site-compare').replaceChildren(); return; }
  const best = (vals) => { const m = Math.max(...vals.filter((v) => v != null)); return Number.isFinite(m) ? m : null; };
  const row = (label, vals, fmt = (v) => v ?? '–') => {
    const b = best(vals);
    return h('tr', {}, h('th', {}, label), vals.map((v) => h('td', { class: v != null && v === b ? 'best' : '' }, fmt(v))));
  };
  $('site-compare').replaceChildren(h('div', { class: 'card' }, h('h3', {}, spr('pad'), '후보지 비교'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'cmp' },
      h('thead', {}, h('tr', {}, h('th', {}, '기준 (가중치)'), sites.map((x) => h('th', {}, x.name)))),
      h('tbody', {},
        CRITERIA.filter(([k]) => S.siteWeights[k]).map(([k, label]) => row(`${label} ×${S.siteWeights[k]}`, sites.map((x) => x.scores[k]))),
        row('평당가 (낮을수록 좋음)', sites.map((x) => (x.price && x.area ? -Math.round(x.price / (x.area / PYEONG)) : null)), (v) => (v == null ? '–' : won(-v))),
        h('tr', { class: 'total' }, h('th', {}, '필수 조건'), sites.map((x) => {
          const f = siteFails(x).length, u = CHECKS.filter(([k]) => x.checks[k] == null).length;
          return h('td', { class: f ? 'bad' : '' }, f ? `✕ ${f}` : u ? `? ${u}` : '○ 전부');
        })),
        row('총점', sites.map((x) => siteScore(x).pct), (v) => (v == null ? '–' : `${v}점`)))))));
}

function renderRoadmap() {
  $('roadmap').replaceChildren(...Object.keys(PILLARS).map((p) =>
    roadmapCard(p, S.roadmap.filter((r) => r.pillar === p), (r) => h('li', {},
      h('span', { class: 'grow' }, r.title),
      h('select', { onchange: (e) => { r.status = e.target.value; save(); } },
        Object.entries(STATUS).map(([v, label]) => h('option', { value: v, selected: r.status === v }, label))),
      pubToggle(r), del('roadmap', r)))));
}

function renderLogs() {
  $('logs').replaceChildren(...[...S.logs].sort(byDateDesc('date')).map((l) => h('li', {},
    h('span', { class: 'date' }, l.date), pillarChip(l.pillar), h('span', { class: 'grow' }, l.text), pubToggle(l), del('logs', l))));
  if (!S.logs.length) $('logs').append(empty('아직 기록이 없습니다.'));
}

function renderBatches() {
  const numInput = (b, key, placeholder) => h('input', { type: 'number', min: 0, value: b[key] ?? '', placeholder, 'aria-label': placeholder,
    onchange: (e) => { b[key] = e.target.value === '' ? null : +e.target.value; save(); } });
  $('batches').replaceChildren(...[...S.batches].sort(byDateDesc('setDate')).map((b) => h('li', {},
    h('span', { class: 'grow' }, h('b', {}, b.breed), ` · 입란 ${b.setDate} · ${b.eggsSet ?? '?'}개`,
      h('div', { class: 'muted' }, b.hatched != null
        ? `부화율 ${pct(b.hatched, b.eggsSet)}%` + (b.fertile ? ` (유정란 대비 ${pct(b.hatched, b.fertile)}%)` : '')
        : `부화 예정 ${addDays(b.setDate, 21)}`)),
    h('span', { class: 'batch-inputs' }, numInput(b, 'fertile', '유정란'), numInput(b, 'hatched', '부화')), pubToggle(b), del('batches', b))));
  if (!S.batches.length) $('batches').append(empty('아직 배치가 없습니다.'));
}

function renderReviews() {
  $('reviews').replaceChildren(...[...S.reviews].sort(byDateDesc('month')).map((r) => h('li', {},
    h('span', { class: 'date' }, r.month),
    h('span', { class: 'grow' },
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, Object.keys(PILLARS).map((p) =>
        h('span', { class: 'chip', style: `--c:var(--${p})` }, PILLARS[p], ' ', hearts(r.scores[p])))),
      r.note && h('div', { class: 'muted' }, r.note),
      (() => { const bv = monthBreedViews(r.month); return bv.length ? h('div', { class: 'muted' }, '품종별 조회수: ',
        bv.map(([b, g]) => `${b} ${g.views.toLocaleString()} (${g.n}편)`).join(' · ')) : null; })()),
    del('reviews', r))));
  if (!S.reviews.length) $('reviews').append(empty('아직 평가가 없습니다.'));
}

// ---- 디지털 트윈 개체
const SEX = { hen: '암', rooster: '수', unknown: '미확인' };
const BIRD_ST = { alive: '사육 중', sold: '분양', dead: '폐사' };
const ageDays = (d) => (d ? Math.max(0, Math.floor((Date.parse(today()) - Date.parse(d)) / 86400000)) : null);
const stageName = (a) => (a == null ? '' : a < 35 ? '병아리' : a < 140 ? '중닭' : '성계');
const batchLabel = (b) => `${b.setDate} ${b.breed} (${b.eggsSet ?? '?'}개)`;

function renderBirds() {
  const sel = $('bird-batch'), cur = sel.value;
  sel.replaceChildren(h('option', { value: '' }, '배치 없음 (외부 입양)'),
    ...[...S.batches].sort(byDateDesc('setDate')).map((b) => h('option', { value: b.id, selected: b.id === cur }, batchLabel(b))));
  const list = [...S.birds].sort((a, b) => (a.status === 'alive' ? 0 : 1) - (b.status === 'alive' ? 0 : 1) || (b.hatchDate || '').localeCompare(a.hatchDate || ''));
  $('birds').replaceChildren(...list.map((x) => {
    const a = ageDays(x.hatchDate), batch = S.batches.find((b) => b.id === x.batchId);
    return h('li', { class: x.status !== 'alive' ? 'off' : '' },
      spr(a != null && a < 35 ? 'chick' : 'hen'),
      h('span', { class: 'grow' }, h('b', {}, x.name || '(이름 없음)'), x.tag ? h('span', { class: 'muted' }, ` #${x.tag}`) : null,
        ` · ${x.breed} · ${SEX[x.sex]}`,
        h('div', { class: 'muted' }, [x.hatchDate ? `${x.hatchDate} 부화 · ${a}일령 ${stageName(a)}` : '부화일 미입력', batch ? `배치 ${batchLabel(batch)}` : null].filter(Boolean).join(' · '))),
      h('select', { 'aria-label': '암수', onchange: (e) => { x.sex = e.target.value; save(); } },
        Object.entries(SEX).map(([v, l]) => h('option', { value: v, selected: x.sex === v }, l))),
      h('select', { 'aria-label': '상태', onchange: (e) => { x.status = e.target.value; save(); } },
        Object.entries(BIRD_ST).map(([v, l]) => h('option', { value: v, selected: x.status === v }, l))),
      pubToggle(x), del('birds', x));
  }));
  if (!S.birds.length) $('birds').append(empty('아직 등록한 개체가 없습니다.'));
}

// ---- 품종 평가: 시세 · 영상 · 부화율을 품종별로 모아 주력 품종 후보를 고른다
const KIND = { chick: '병아리', grower: '중닭', adult: '성계', egg: '종란' };
const DEFAULT_BREEDS = ['실키', '청계', '폴리쉬', '브라마', '세라마'];
const wonFull = (n) => (n == null ? '–' : `${n.toLocaleString()}원`);
const normBreed = (b) => b.trim().replace(/\s+/g, ' ');

function breedStats() {
  const names = new Set();
  for (const x of [...S.prices, ...S.videos, ...S.batches]) if (x.breed) names.add(normBreed(x.breed));
  return [...names].map((breed) => {
    const pr = S.prices.filter((x) => normBreed(x.breed) === breed && x.price != null);
    const vids = S.videos.filter((v) => normBreed(v.breed) === breed);
    const viewed = vids.filter((v) => v.views != null);
    const bt = S.batches.filter((b) => normBreed(b.breed) === breed && b.hatched != null && b.eggsSet);
    const set = bt.reduce((a, b) => a + b.eggsSet, 0), hatched = bt.reduce((a, b) => a + b.hatched, 0);
    return {
      breed,
      price: Object.fromEntries(Object.keys(KIND).map((k) => { const a = pr.filter((x) => x.kind === k); return [k, { n: a.length, med: geo.median(a.map((x) => x.price)) }]; })),
      nPrice: pr.length,
      nVideo: vids.length,
      avgViews: viewed.length ? Math.round(viewed.reduce((a, v) => a + v.views, 0) / viewed.length) : null,
      subs: vids.reduce((a, v) => a + (v.subs || 0), 0),
      hatchRate: set ? pct(hatched, set) : null, hatchN: set,
    };
  }).sort((a, b) => (b.avgViews ?? -1) - (a.avgViews ?? -1) || b.nPrice - a.nPrice);
}

function renderBreeds() {
  const stats = breedStats();
  $('breed-list').replaceChildren(...[...new Set([...DEFAULT_BREEDS, ...stats.map((x) => x.breed)])].map((b) => h('option', { value: b })));
  // 주력 후보: 영상 2편 이상 · 시세 5건 이상인 품종 중 평균 조회수 상위 2개
  const ready = stats.filter((x) => x.nVideo >= 2 && x.nPrice >= 5 && x.avgViews != null);
  const picks = new Set(ready.slice(0, 2).map((x) => x.breed));
  const maxViews = Math.max(1, ...stats.map((x) => x.avgViews || 0));
  $('breed-table').replaceChildren(
    h('h3', {}, spr('hen'), '품종 비교', h('span', { class: 'muted', style: 'font-weight:400' }, ' — 조회수 순')),
    stats.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'cmp breed-cmp' },
      h('thead', {}, h('tr', {}, ['품종', '병아리', '성계', '종란', '시세 기록', '영상', '평균 조회수', '구독 증가', '부화율'].map((t) => h('th', {}, t)))),
      h('tbody', {}, stats.map((x) => h('tr', {},
        h('th', {}, x.breed, picks.has(x.breed) ? h('span', { class: 'chip pick' }, '주력 후보') : null),
        ...['chick', 'adult', 'egg'].map((k) => h('td', { title: `${x.price[k].n}건` }, x.price[k].n ? wonFull(x.price[k].med) : '–')),
        h('td', { class: x.nPrice < 5 ? 'thin' : '' }, `${x.nPrice}건`),
        h('td', {}, `${x.nVideo}편`),
        h('td', {}, x.avgViews == null ? '–' : h('span', { class: 'vbar' }, h("i", { style: `width:${Math.max(2, Math.round((x.avgViews / maxViews) * 60))}px` }), x.avgViews.toLocaleString())),
        h('td', {}, x.subs ? `+${x.subs.toLocaleString()}` : '–'),
        h('td', {}, x.hatchRate == null ? '–' : `${x.hatchRate}% (${x.hatchN}개)`)))))) : h('p', {}, '아직 기록이 없습니다. 아래에서 시세와 영상을 기록하면 품종별로 모입니다.'),
    h('p', { class: 'muted', style: 'margin-top:8px' }, '시세는 중간값입니다. 영상 2편 이상 · 시세 5건 이상 모인 품종 중 평균 조회수 상위 2개를 주력 후보로 표시합니다. 부화율은 부화 배치 기록에서 같은 품종 이름으로 가져옵니다.'));

  $('prices').replaceChildren(...[...S.prices].sort(byDateDesc('date')).map((x) => h('li', {},
    h('span', { class: 'date' }, x.date),
    h('span', { class: 'grow' }, h('b', {}, x.breed), ` · ${KIND[x.kind]} · `, h('b', {}, wonFull(x.price)),
      (x.source || x.note) ? h('div', { class: 'muted' }, [x.source, x.note].filter(Boolean).join(' · ')) : null),
    del('prices', x))));
  if (!S.prices.length) $('prices').append(empty('아직 시세 기록이 없습니다.'));

  const numIn = (v, key, label) => h('input', { type: 'number', min: 0, value: v[key] ?? '', placeholder: label, 'aria-label': label, style: 'width:100px',
    onchange: (e) => { v[key] = e.target.value === '' ? null : Math.max(0, +e.target.value); save(); } });
  $('videos').replaceChildren(...[...S.videos].sort(byDateDesc('date')).map((v) => h('li', {},
    h('span', { class: 'date' }, v.date),
    h('span', { class: 'grow' }, h('b', {}, v.breed), ` · ${v.title}`),
    h('span', { class: 'batch-inputs' }, numIn(v, 'views', '조회수'), numIn(v, 'subs', '구독 증가')),
    del('videos', v))));
  if (!S.videos.length) $('videos').append(empty('아직 영상 기록이 없습니다.'));
}

// ---- 동호회 · 시세 조사처 (검색으로 실제 글이 확인된 곳만 기본값으로 둔다)
const LINK_KIND = { community: '동호회', market: '분양 · 장터', info: '정보' };
const DEFAULT_LINKS = [
  ['닭을 좋아하는 사람들의 모임 (다음 카페)', 'https://cafe.daum.net/cock', 'community', '관상닭 품종 분양 글'],
  ['귀농사모 · 닭 오리 동호회 (다음 카페)', 'https://m.cafe.daum.net/refarm/RIRQ', 'community', '청계 · 실키 종란, 병아리 분양'],
  ['귀농사모 · 가축분양방 (다음 카페)', 'https://m.cafe.daum.net/refarm/6Ezu', 'market', '토종닭 · 청계 병아리 분양'],
  ['제주도 닭카페 (다음 카페)', 'https://cafe.daum.net/jeju-2888', 'community', '부화기 만들기 · 병아리 키우기'],
  ['단양관상조류원 (다음 카페)', 'https://cafe.daum.net/0114865038', 'info', '관상조 · 볏 품종 이야기'],
  ['생명의낙원 농장 (다음 카페)', 'https://cafe.daum.net/hahmaj', 'info', '닭 · 병아리 사육 경험담'],
  ['당근 모임 · 관상닭', 'https://www.daangn.com/kr/group/%EA%B4%80%EC%83%81%EB%8B%AD-m21427y694iu/', 'market', '지역 직거래 시세'],
  ['당근 모임 · 관상닭 청계닭', 'https://www.daangn.com/kr/group/%EA%B4%80%EC%83%81%EB%8B%AD-%EC%B2%AD%EA%B3%84%EB%8B%AD-exgqha6hwp9e/', 'market', '지역 직거래 시세'],
  ['당근 모임 · 부화방', 'https://www.daangn.com/kr/group/%EB%B6%80%ED%99%94%EB%B0%A9-d2vv8qixz1gf/', 'community', '부화 · 병아리 거래'],
];

function renderLinks() {
  const ul = $('links');
  ul.replaceChildren(...S.links.map((l) => h('li', {},
    h('span', { class: 'chip' }, LINK_KIND[l.kind]),
    h('span', { class: 'grow' }, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.title),
      l.note ? h('div', { class: 'muted' }, l.note) : null),
    h('button', { type: 'button', class: 'outline btn sm', onclick: () => {
      const f = $('f-prices'); f.source.value = l.title.replace(/\s*\(.*\)$/, '').slice(0, 40); f.breed.focus();
      f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } }, '시세 기록'),
    pubToggle(l), del('links', l))));
  const missing = DEFAULT_LINKS.filter(([, url]) => !S.links.some((l) => l.url === url));
  if (missing.length) ul.append(h('li', { class: 'empty' }, h('button', { type: 'button', class: 'btn sm', onclick: () => {
    S.links.push(...missing.map(([title, url, kind, note]) => ({ id: newId(), title, url, kind, note, public: false })));
    save();
  } }, `확인된 동호회 ${missing.length}곳 추가`)));
}

// 그 달에 올린 영상의 품종별 조회수
function monthBreedViews(month) {
  const m = new Map();
  for (const v of S.videos.filter((x) => x.date.slice(0, 7) === month)) {
    const b = normBreed(v.breed), g = m.get(b) || { views: 0, n: 0 };
    g.views += v.views || 0; g.n++; m.set(b, g);
  }
  return [...m].sort((a, b) => b[1].views - a[1].views);
}

function render() { renderDash(); renderSites(); renderRoadmap(); renderLogs(); renderBatches(); renderBirds(); renderBreeds(); renderLinks(); renderReviews(); }

function onSubmit(formId, build) {
  $(formId).addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    build(Object.fromEntries(new FormData(f)), f);
    for (const el of f.querySelectorAll('input[type=text], input:not([type]), input[type=number], input[type=url]')) el.value = '';
    save();
  });
}
const newId = () => crypto.randomUUID();

onSubmit('f-sites', (d) => S.sites.push({ id: newId(), name: d.name, address: d.address,
  area: d.area === '' ? null : +d.area, price: d.price === '' ? null : +d.price, note: '', status: 'candidate',
  scores: Object.fromEntries(CRITERIA.map(([k]) => [k, null])), checks: Object.fromEntries(CHECKS.map(([k]) => [k, null])) }));
onSubmit('f-roadmap', (d) => S.roadmap.push({ id: newId(), pillar: d.pillar, title: d.title, status: 'todo', public: !!d.public }));
onSubmit('f-logs', (d) => S.logs.push({ id: newId(), date: d.date, pillar: d.pillar, text: d.text, public: !!d.public }));
onSubmit('f-batches', (d) => S.batches.push({ id: newId(), setDate: d.setDate, breed: d.breed, eggsSet: +d.eggsSet, fertile: null, hatched: null, public: !!d.public }));
onSubmit('f-prices', (d) => S.prices.push({ id: newId(), date: d.date, breed: normBreed(d.breed), kind: d.kind,
  price: Math.max(0, +d.price), source: d.source.trim(), note: d.note }));
onSubmit('f-videos', (d) => S.videos.push({ id: newId(), date: d.date, breed: normBreed(d.breed), title: d.title,
  views: d.views === '' ? null : Math.max(0, +d.views), subs: d.subs === '' ? null : Math.max(0, +d.subs) }));
onSubmit('f-birds', (d) => S.birds.push({ id: newId(), batchId: d.batchId, breed: normBreed(d.breed), name: d.name.trim(), tag: d.tag.trim(),
  sex: d.sex, hatchDate: d.hatchDate, status: 'alive', public: !!d.public, note: '' }));
$('bird-batch').addEventListener('change', (e) => {
  const b = S.batches.find((x) => x.id === e.target.value), f = $('f-birds');
  if (!b) return;
  f.breed.value = b.breed;
  if (b.setDate) f.hatchDate.value = addDays(b.setDate, 21);
});
onSubmit('f-links', (d) => S.links.push({ id: newId(), title: d.title.trim(), url: d.url.trim(), kind: d.kind, note: d.note.trim(), public: !!d.public }));
onSubmit('f-reviews', (d) => {
  S.reviews = S.reviews.filter((r) => r.month !== d.month); // 같은 달은 덮어쓴다
  S.reviews.push({ id: newId(), month: d.month, note: d.note,
    scores: Object.fromEntries(Object.keys(PILLARS).map((p) => [p, d[`score-${p}`] === '' ? null : +d[`score-${p}`]])) });
});

// 폼 초기값
for (const sel of document.querySelectorAll('select[name=pillar]'))
  sel.append(...Object.entries(PILLARS).map(([v, label]) => h('option', { value: v }, label)));
$('score-inputs').append(...Object.entries(PILLARS).map(([p, label]) =>
  h('input', { type: 'number', name: `score-${p}`, min: 1, max: 5, placeholder: label, title: `${label} (1~5)`, style: 'width:92px' })));
for (const el of document.querySelectorAll('input[type=date]')) el.value = today();
document.querySelector('input[type=month]').value = today().slice(0, 7);

$('tabs').addEventListener('click', (e) => {
  const tab = e.target.dataset.tab;
  if (!tab) return;
  for (const b of $('tabs').children) b.classList.toggle('on', b === e.target);
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== tab;
  if (tab === 'sites') { ensureMap(); map?.invalidateSize(); }
});
$('map-fit').addEventListener('click', () => { ensureMap(); fitSites(); });
$('map-measure').addEventListener('click', () => { ensureMap(); setPick(null); toggleMeasure(); });
$('map-rings').addEventListener('change', () => drawRings());
$('map-scan').addEventListener('click', () => scanView());
$('scan-mode').addEventListener('change', () => { drawScan(); if (scan) renderScan(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pickFor) setPick(null); else if (measuring) toggleMeasure(); } });
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/'; });

async function runSearch(q) {
  const ul = $('search-results');
  ul.hidden = false;
  if (!geo.hasVworld()) { ul.replaceChildren(h('li', { class: 'empty' }, '주소 검색은 브이월드 키가 필요합니다.')); return; }
  ul.replaceChildren(h('li', { class: 'empty' }, '검색 중…'));
  try {
    const res = await geo.search(q);
    ul.replaceChildren(...(res.length ? res.map((r) => h('li', {},
      h('span', { class: 'grow' }, r.title),
      h('button', { type: 'button', class: 'outline btn sm', onclick: () => { ul.hidden = true; map.setView([r.lat, r.lng], 17); inspect(r.lat, r.lng); } }, '이동 · 조사')))
      : [h('li', { class: 'empty' }, '결과가 없습니다. 지번 주소로 입력해 보세요.')]));
  } catch (e) { ul.replaceChildren(h('li', { class: 'empty' }, `검색 실패: ${e.message}`)); }
}
$('map-search').addEventListener('submit', (e) => { e.preventDefault(); ensureMap(); const q = e.target.q.value.trim(); if (q) runSearch(q); });
$('f-market').addEventListener('submit', (e) => { e.preventDefault(); loadMarket(e.target.lawd.value, +e.target.months.value); });
document.querySelector('#f-market [name=jimok]').addEventListener('change', renderMarket);

const cfg = await geo.loadConfig();
$('geo-status').textContent = [
  cfg.vworldKey ? '브이월드 연결됨 (위성 · 지적도 · 필지 조사)' : '브이월드 키 없음 — Esri 위성과 OpenStreetMap 건물로 동작',
  cfg.dataGoKr ? '실거래가 연결됨' : '실거래가 키 없음',
].join(' · ');
S = await api('GET');
document.querySelector('#f-market [name=lawd]').value = (S.sites.find((x) => x.pnu)?.pnu || '44200').slice(0, 5);
render();
