// 운영 데이터 전체는 KV 의 단일 키에 JSON 으로 저장한다. (1인 운영 기준)
const KEY = 'state';
export const PILLARS = ['coop', 'farm', 'youtube', 'game'];
const STATUS = ['todo', 'doing', 'done'];
// 부지 선정: 점수 기준(가중치 0~5)과 필수 조건(ok / no / 미확인)
export const SITE_WEIGHTS = { price: 3, area: 3, access: 3, neighbor: 4, utility: 3, terrain: 2, farmland: 2, scenery: 1 };
export const SITE_CHECKS = ['zone', 'road', 'build', 'protect', 'power'];
const SITE_STATUS = ['candidate', 'visited', 'shortlist', 'dropped', 'chosen'];
// 품종 평가: 시세 기록 구분과 영상 기록
export const PRICE_KINDS = ['chick', 'grower', 'adult', 'egg'];
// 디지털 트윈: 실제 개체 한 마리 = 레코드 하나
export const BIRD_SEX = ['hen', 'rooster', 'unknown'];
export const BIRD_STATUS = ['alive', 'sold', 'dead'];
// 동호회 · 시세 조사처 링크
export const LINK_KINDS = ['community', 'market', 'info'];
const httpsUrl = (v) => { const u = str(v, 300).trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ''; };

const seedRoadmap = [
  ['coop', '품종별 개체·혈통 기록 양식 확정', 'doing'],
  ['coop', '부화 배치 기록 시작 (입란 → 검란 → 부화)', 'todo'],
  ['coop', '계사 온습도 센서 설치 및 데이터 수집', 'todo'],
  ['farm', '작부 계획과 밭 구획도 작성', 'todo'],
  ['farm', '계분 퇴비 → 밭 순환 기록', 'todo'],
  ['youtube', '채널 콘셉트와 첫 10편 기획', 'todo'],
  ['youtube', '부화 21일 타임랩스 촬영', 'todo'],
  ['game', '양계 타이쿤 핵심 루프 기획서', 'todo'],
  ['game', '실제 부화·산란 데이터를 게임 밸런스에 반영', 'todo'],
];

export function seed() {
  return {
    roadmap: seedRoadmap.map(([pillar, title, status], i) => ({ id: `seed${i}`, pillar, title, status, public: true })),
    logs: [],
    batches: [],
    reviews: [],
    sites: [],
    siteWeights: { ...SITE_WEIGHTS },
    prices: [],
    videos: [],
    birds: [],
    links: [],
  };
}

const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const num = (v, max = 1e6) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(Math.max(Math.round(+v), 0), max) : null);
const date = (v) => (/^\d{4}-\d{2}(-\d{2})?$/.test(v) ? v : '');
const pillar = (v) => (PILLARS.includes(v) ? v : 'coop');
const coord = (v, lim) => (v !== null && v !== '' && Number.isFinite(+v) && Math.abs(+v) <= lim ? Math.round(+v * 1e6) / 1e6 : null);
const score = (v) => { const n = num(v, 5); return n >= 1 ? n : null; };
const list = (v) => (Array.isArray(v) ? v.slice(0, 2000) : []);
const id = (v) => str(v, 40) || crypto.randomUUID();

// 저장 전에 알려진 필드만 남기고 타입·길이를 강제한다.
export function sanitize(input) {
  const s = input && typeof input === 'object' ? input : {};
  return {
    roadmap: list(s.roadmap).map((r) => ({
      id: id(r.id), pillar: pillar(r.pillar), title: str(r.title, 200),
      status: STATUS.includes(r.status) ? r.status : 'todo', public: !!r.public,
    })),
    logs: list(s.logs).map((l) => ({
      id: id(l.id), date: date(l.date), pillar: pillar(l.pillar), text: str(l.text, 2000), public: !!l.public,
    })),
    batches: list(s.batches).map((b) => ({
      id: id(b.id), setDate: date(b.setDate), breed: str(b.breed, 80),
      eggsSet: num(b.eggsSet), fertile: num(b.fertile), hatched: num(b.hatched), public: !!b.public,
    })),
    reviews: list(s.reviews).map((r) => ({
      id: id(r.id), month: date(r.month), note: str(r.note, 2000),
      scores: Object.fromEntries(PILLARS.map((p) => [p, num(r.scores?.[p], 5)])),
    })),
    sites: list(s.sites).map((x) => ({
      id: id(x.id), name: str(x.name, 80), address: str(x.address, 200),
      area: num(x.area, 1e8), price: num(x.price, 1e9), note: str(x.note, 4000),
      lat: coord(x.lat, 90), lng: coord(x.lng, 180),
      pnu: /^\d{19}$/.test(x.pnu) ? x.pnu : '',
      survey: x.survey && typeof x.survey === 'object' ? {
        at: date(x.survey.at), jimok: str(x.survey.jimok, 40), jiga: num(x.survey.jiga, 1e9),
        landUses: list(x.survey.landUses).slice(0, 60).map((u) => str(u, 120)),
        nearest: num(x.survey.nearest, 1e5), bldg200: num(x.survey.bldg200, 1e5), bldg500: num(x.survey.bldg500, 1e5),
        source: str(x.survey.source, 20),
      } : null,
      status: SITE_STATUS.includes(x.status) ? x.status : 'candidate',
      scores: Object.fromEntries(Object.keys(SITE_WEIGHTS).map((k) => [k, score(x.scores?.[k])])),
      checks: Object.fromEntries(SITE_CHECKS.map((k) => [k, ['ok', 'no'].includes(x.checks?.[k]) ? x.checks[k] : null])),
    })),
    prices: list(s.prices).map((x) => ({
      id: id(x.id), date: date(x.date), breed: str(x.breed, 80), kind: PRICE_KINDS.includes(x.kind) ? x.kind : 'chick',
      price: num(x.price, 1e9), source: str(x.source, 40), note: str(x.note, 300),
    })),
    videos: list(s.videos).map((v) => ({
      id: id(v.id), date: date(v.date), breed: str(v.breed, 80), title: str(v.title, 200),
      views: num(v.views, 1e10), subs: num(v.subs, 1e8),
    })),
    birds: list(s.birds).map((b) => ({
      id: id(b.id), tag: str(b.tag, 20), name: str(b.name, 40), breed: str(b.breed, 80),
      sex: BIRD_SEX.includes(b.sex) ? b.sex : 'unknown', hatchDate: date(b.hatchDate), batchId: str(b.batchId, 40),
      status: BIRD_STATUS.includes(b.status) ? b.status : 'alive', public: !!b.public, note: str(b.note, 500),
    })),
    links: list(s.links).map((l) => ({
      id: id(l.id), title: str(l.title, 80), url: httpsUrl(l.url), kind: LINK_KINDS.includes(l.kind) ? l.kind : 'community',
      note: str(l.note, 200), public: !!l.public,
    })).filter((l) => l.url),
    siteWeights: Object.fromEntries(Object.entries(SITE_WEIGHTS).map(([k, d]) => [k, num(s.siteWeights?.[k], 5) ?? d])),
  };
}

export async function loadState(env) {
  const raw = env.STATE && (await env.STATE.get(KEY));
  return raw ? sanitize(JSON.parse(raw)) : seed();
}

export async function saveState(env, input) {
  const state = sanitize(input);
  await env.STATE.put(KEY, JSON.stringify(state));
  return state;
}

// 공개 페이지로 나가는 데이터: public 플래그가 켜진 항목만. 평가(reviews)와 부지(sites)는 절대 포함하지 않는다.
export function publicView(state) {
  const strip = ({ public: _p, ...rest }) => rest;
  return {
    roadmap: state.roadmap.filter((r) => r.public).map(strip),
    logs: state.logs.filter((l) => l.public).map(strip),
    batches: state.batches.filter((b) => b.public).map(strip),
    links: state.links.filter((l) => l.public).map(({ public: _p, id: _i, ...rest }) => rest),
  };
}
