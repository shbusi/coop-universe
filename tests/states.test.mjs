import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATE_BREEDS, RIVALRIES, season, rivalryOf, stateScore, standings, seedOrder, bracket, MIN_COOPS } from '../site/game/states.js';
import { REGIONS } from '../site/game/regions.js';

const ids = REGIONS.us.areas.map((a) => a.id);

test('품종 · 라이벌의 주 코드가 지도에 있다', () => {
  for (const k of Object.keys(STATE_BREEDS)) assert.ok(ids.includes(k), k);
  for (const [a, b] of RIVALRIES) assert.ok(ids.includes(a) && ids.includes(b));
  for (const [k, v] of Object.entries(STATE_BREEDS)) assert.equal(REGIONS.us.areas.find((a) => a.id === k).breed, v.breed, k);
});

test('박람회 시즌', () => {
  assert.deepEqual(season('2026-12-04'), { phase: 'pre', year: 2027, starts: '2027-08-01', daysLeft: 240 });
  assert.equal(season('2027-07-31').daysLeft, 1);
  assert.equal(season('2027-08-01').round, 0);
  assert.equal(season('2027-08-08').round, 1);
  assert.equal(season('2027-09-11').round, 5);
  assert.equal(season('2027-09-12').phase, 'champion');
});

test('라이벌은 주마다 돌아간다', () => {
  assert.notDeepEqual(rivalryOf('2026-12-01'), rivalryOf('2026-12-08'));
  assert.deepEqual(rivalryOf('2026-12-01'), rivalryOf('2026-12-06'));
});

test('비율로 겨룬다: 큰 주가 수로 이기지 않는다 · 근친은 깎인다', () => {
  const big = stateScore({ coops: 500, eggsSet: 5000, hatched: 3500, chicks: 3500, rare: 540, meanF: 0 });
  const small = stateScore({ coops: 4, eggsSet: 60, hatched: 57, chicks: 57, rare: 9, meanF: 0 });
  assert.ok(small.score > big.score);
  const inbred = stateScore({ coops: 4, eggsSet: 60, hatched: 57, chicks: 57, rare: 9, meanF: 0.25 });
  assert.ok(inbred.score < small.score / 1.5);
  // 표본이 작으면 기본값 쪽으로 (알 2개 2마리로 100% 가 되지 않는다)
  assert.ok(stateScore({ coops: 3, eggsSet: 2, hatched: 2, chicks: 2, rare: 2, meanF: 0 }).hatchS < 0.9);
  const s = standings({ WY: { coops: MIN_COOPS - 1, eggsSet: 50, hatched: 50, chicks: 50, rare: 20 }, RI: { coops: 3, eggsSet: 10, hatched: 8, chicks: 8, rare: 1 } });
  assert.equal(s[0].id, 'RI'); // 자격(닭장 수) 먼저
});

test('토너먼트: 표준 시드 · 부전승 · 진행', () => {
  assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const seeds = ids.slice(); // 51개 주 → 13개 부전승
  const r = bracket(seeds);
  assert.equal(r[0].length, 32);
  assert.equal(r[0].filter((g) => g.bye).length, 13);
  assert.equal(r.length, 1); // 점수가 없으면 1라운드에서 멈춤
  const all = (fn) => Object.fromEntries(seeds.map((id, i) => [id, fn(i)]));
  const weekly = Array.from({ length: 6 }, () => all((i) => 1000 - i)); // 높은 시드가 늘 이김
  const done = bracket(seeds, weekly);
  assert.equal(done.length, 6);
  assert.equal(done[5][0].winner, seeds[0]);
  assert.deepEqual([done[5][0].a, done[5][0].b].sort(), [seeds[0], seeds[1]].sort());
});

test('실측 지도: 51개 주 경로 · 색 단계', async () => {
  const { tileLevel } = await import('../site/game/states.js');
  const { PATHS, CENTERS, VIEWBOX } = await import('../site/game/us-map.js');
  assert.deepEqual(Object.keys(PATHS).sort(), ids.slice().sort());
  assert.equal(VIEWBOX, '0 0 975 610');
  for (const id of ids) assert.match(PATHS[id], /^M[\d.,-]+L/, id);
  for (const [id, [x, y]] of Object.entries(CENTERS)) assert.ok(x > 0 && x < 975 && y > 0 && y < 610, id);
  assert.ok(CENTERS.TX[2] > CENTERS.RI[2] * 50); // 실측 넓이
  assert.equal(tileLevel(0, 10), 0);
  assert.equal(tileLevel(1, 1), 1);
  assert.equal(tileLevel(100, 100), 4);
});
