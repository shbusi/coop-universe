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
let map, pinLayer, ringLayer, measureLayer, selectedSite = null, pickFor = null, measuring = false, measurePts = [];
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
  sat.addTo(map);
  L.control.layers({ '위성': sat, '일반 지도': osm }, null, { position: 'topright' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  ringLayer = L.layerGroup().addTo(map);
  pinLayer = L.layerGroup().addTo(map);
  measureLayer = L.layerGroup().addTo(map);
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
  }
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
      x.lat != null ? h('div', { class: 'links muted' }, '바로가기: ', kakaoLinks(x)) : null,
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
      r.note && h('div', { class: 'muted' }, r.note)),
    del('reviews', r))));
  if (!S.reviews.length) $('reviews').append(empty('아직 평가가 없습니다.'));
}

function render() { renderDash(); renderSites(); renderRoadmap(); renderLogs(); renderBatches(); renderReviews(); }

function onSubmit(formId, build) {
  $(formId).addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    build(Object.fromEntries(new FormData(f)), f);
    for (const el of f.querySelectorAll('input[type=text], input:not([type]), input[type=number]')) el.value = '';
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
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pickFor) setPick(null); else if (measuring) toggleMeasure(); } });
$('logout').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/'; });

S = await api('GET');
render();
