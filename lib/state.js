// 운영 데이터 전체는 KV 의 단일 키에 JSON 으로 저장한다. (1인 운영 기준)
const KEY = 'state';
export const PILLARS = ['coop', 'farm', 'youtube', 'game'];
const STATUS = ['todo', 'doing', 'done'];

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
  };
}

const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const num = (v, max = 1e6) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(Math.max(Math.round(+v), 0), max) : null);
const date = (v) => (/^\d{4}-\d{2}(-\d{2})?$/.test(v) ? v : '');
const pillar = (v) => (PILLARS.includes(v) ? v : 'coop');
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

// 공개 페이지로 나가는 데이터: public 플래그가 켜진 항목만. 평가(reviews)는 절대 포함하지 않는다.
export function publicView(state) {
  const strip = ({ public: _p, ...rest }) => rest;
  return {
    roadmap: state.roadmap.filter((r) => r.public).map(strip),
    logs: state.logs.filter((l) => l.public).map(strip),
    batches: state.batches.filter((b) => b.public).map(strip),
  };
}
