// 주(州) 대항: 주의 닭 이야기 · 라이벌 · 주 박람회 시즌 · 비율 기반 점수 · 토너먼트.
// 원칙: 인구가 많은 주가 저절로 이기지 않게 "비율"로 겨룬다. 근친은 점수를 깎는다. 돈으로 살 수 있는 점수는 없다.
import { BASE_HATCH } from './pedigree.js';

// 그 주에서 만들어진 품종 · 주 상징 닭 (출처: 각 품종 연혁. how: developed = 그 주에서 개량, uncertain = 대부분의 자료가 그 주로 봄)
export const STATE_BREEDS = {
  RI: { breed: 'Rhode Island Red', year: '1880s', how: 'developed', symbol: 'Rhode Island Red' },
  DE: { breed: 'Delaware', year: '1940', how: 'developed', symbol: 'Blue Hen chicken' },
  MA: { breed: 'Plymouth Rock', year: '1840s', how: 'developed' },
  NH: { breed: 'New Hampshire', year: '1910s', how: 'developed' },
  NJ: { breed: 'Jersey Giant', year: '1880s', how: 'developed' },
  NY: { breed: 'Wyandotte', year: '1870s', how: 'uncertain' },
  OH: { breed: 'Buckeye', year: '1890s', how: 'developed' },
  IA: { breed: 'Iowa Blue', year: '1900s', how: 'developed' },
  MD: { breed: 'Lamona', year: '1912', how: 'developed', rare: true },
};

// 이웃 주끼리의 오랜 스포츠 라이벌 (정치 구도와 무관한 것만)
export const RIVALRIES = [['OH', 'MI'], ['TX', 'OK'], ['KS', 'MO'], ['MN', 'WI'], ['FL', 'GA'], ['NC', 'SC'], ['WA', 'OR'], ['ND', 'SD'], ['NY', 'NJ'], ['IA', 'NE'], ['KY', 'TN'], ['AZ', 'NM']];

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const weekIndex = (date) => Math.floor((Date.parse(date) - Date.parse('2024-01-01')) / (7 * DAY)); // 월요일 기준 연속 주차
export const rivalryOf = (date) => RIVALRIES[((weekIndex(date) % RIVALRIES.length) + RIVALRIES.length) % RIVALRIES.length];

// ── 주 박람회 시즌: 8월 1일부터 주 단위 토너먼트 6라운드(64강 → 결승), 9월 말까지 챔피언 전시
export const ROUNDS = 6;
export function season(date) {
  const y = Number(date.slice(0, 4));
  const start = Date.UTC(y, 7, 1), end = Date.UTC(y, 8, 30);
  const t = Date.parse(date);
  if (t < start) return { phase: 'pre', year: y, starts: iso(start), daysLeft: Math.ceil((start - t) / DAY) };
  if (t > end) return { phase: 'pre', year: y + 1, starts: iso(Date.UTC(y + 1, 7, 1)), daysLeft: Math.ceil((Date.UTC(y + 1, 7, 1) - t) / DAY) };
  const round = Math.floor((t - start) / (7 * DAY));
  if (round < ROUNDS) return { phase: 'bracket', year: y, round, roundEnds: iso(start + (round + 1) * 7 * DAY - DAY) };
  return { phase: 'champion', year: y, until: iso(end) };
}

// ── 점수: 표본이 작은 주가 운으로 튀지 않게 기본값 쪽으로 당긴다 (베이즈 평활)
export const BASE_RARE = 40 / 256; // 희귀 + 전설 (출생 해시)
export const MIN_COOPS = 3;
/** agg: { coops, eggsSet, hatched, chicks, rare, meanF } — 한 주(州)의 기간 합계 */
export function stateScore(agg) {
  const hatchS = (agg.hatched + BASE_HATCH * 20) / (agg.eggsSet + 20);
  const rareS = (agg.rare + BASE_RARE * 20) / (agg.chicks + 20);
  const health = Math.max(0, 1 - 2 * (agg.meanF || 0));
  const luck = 0.8 + 0.2 * Math.min(2, rareS / BASE_RARE);
  return { score: Math.round(1000 * hatchS * health * luck), hatchS, rareS, health, qualified: agg.coops >= MIN_COOPS };
}
export function standings(aggs) {
  return Object.entries(aggs).map(([id, a]) => ({ id, ...a, ...stateScore(a) }))
    .sort((a, b) => b.qualified - a.qualified || b.score - a.score || b.coops - a.coops || a.id.localeCompare(b.id));
}

// ── 토너먼트: 64칸 표준 시드 배치 (1 대 64, 32 대 33 …), 시드가 모자라면 상위 시드 부전승
export function seedOrder(n) {
  let o = [1];
  while (o.length < n) { const m = o.length * 2 + 1; o = o.flatMap((s) => [s, m - s]); }
  return o;
}
/** seeds: 시드 순 주 id 배열. weekly[r]: 라운드 r 주간 점수 { id: score }. 동점이면 높은 시드 승. */
export function bracket(seeds, weekly = []) {
  const slots = seedOrder(64).map((s) => seeds[s - 1] || null);
  const seedOf = new Map(seeds.map((id, i) => [id, i + 1]));
  const rounds = [];
  let alive = slots;
  for (let r = 0; r < ROUNDS; r++) {
    const games = [];
    for (let i = 0; i < alive.length; i += 2) {
      const [a, b] = [alive[i], alive[i + 1]];
      let winner = null;
      if (a && !b) winner = a; else if (b && !a) winner = b;
      else if (a && b && weekly[r]) {
        const sa = weekly[r][a] ?? 0, sb = weekly[r][b] ?? 0;
        winner = sa > sb ? a : sb > sa ? b : seedOf.get(a) < seedOf.get(b) ? a : b;
      }
      games.push({ a, b, winner, bye: !!(a && !b) || !!(b && !a) });
    }
    rounds.push(games);
    if (games.some((g) => !g.winner && (g.a || g.b))) break; // 아직 안 끝난 라운드
    alive = games.map((g) => g.winner);
  }
  return rounds;
}

/** 지도 색 단계 0~4 (0 = 비어 있음) — 참여 수의 로그 척도 */
export const tileLevel = (n, max) => (!n ? 0 : 1 + Math.min(3, Math.floor((Math.log(n) / Math.log(Math.max(2, max))) * 3)));
