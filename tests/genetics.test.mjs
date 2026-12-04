import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREEDS, cross, phenotype, DEFAULT_GENOTYPE } from '../site/game/genetics.js';

const g = (over) => ({ ...DEFAULT_GENOTYPE, ...over });
const prob = (list, label) => list.find((x) => x.label === label)?.p ?? 0;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('블루 × 블루 → 블랙 25% · 블루 50% · 스플래시 25%', () => {
  const blue = g({ E: ['E', 'E'], Bl: ['Bl', 'bl'] });
  const r = cross(blue, blue).traits.color.all;
  near(prob(r, '블랙'), 0.25); near(prob(r, '블루'), 0.5); near(prob(r, '스플래시'), 0.25);
});

test('스플래시 × 블랙 → 전부 블루', () => {
  const r = cross(g({ E: ['E', 'E'], Bl: ['Bl', 'Bl'] }), g({ E: ['E', 'E'] })).traits.color.all;
  near(prob(r, '블루'), 1);
});

test('성 연관: 블랙 수탉 × 횡반 암탉 → 수컷 전부 횡반, 암컷 전부 블랙', () => {
  const r = cross(g({ E: ['E', 'E'] }), g({ E: ['E', 'E'], B: ['B', 'W'] }));
  near(prob(r.traits.color.M, '횡반 블랙'), 1);
  near(prob(r.traits.color.F, '블랙'), 1);
  assert.ok(r.notes.some((n) => n.includes('성 감별')));
});

test('볏: R/r P/p × R/r P/p → 호두 9 : 장미 3 : 완두 3 : 홑 1', () => {
  const x = g({ R: ['R', 'r'], P: ['P', 'p'] });
  const r = cross(x, x).traits.comb.all;
  near(prob(r, '호두볏'), 9 / 16); near(prob(r, '장미볏'), 3 / 16); near(prob(r, '완두볏'), 3 / 16); near(prob(r, '홑볏'), 1 / 16);
});

test('실키 깃털은 열성: h/h × H/h → 실키 50%', () => {
  const r = cross(g({ H: ['h', 'h'] }), g({ H: ['H', 'h'] })).traits.feather.all;
  near(prob(r, '실키 깃털'), 0.5);
});

test('열성 백색은 다른 색을 가린다', () => {
  assert.equal(phenotype(g({ E: ['E', 'E'], Bl: ['Bl', 'bl'], C: ['c', 'c'] }), 'M').color, '흰색 (열성 백색)');
});

test('프리즐끼리 교배하면 복지 경고', () => {
  const fr = g({ F: ['F', 'f'] });
  const r = cross(fr, fr);
  near(prob(r.traits.frizzle.all, '심한 곱슬 (깃털 약함)'), 0.25);
  assert.ok(r.notes.some((n) => n.includes('복지')));
});

test('청란: 수탉은 알 색을 보이지 않고 유전자만 전달', () => {
  const r = cross(BREEDS.cheonggye.g, BREEDS['leghorn-white'].g);
  near(prob(r.traits.egg.F, '푸른 알'), 1);
  near(prob(r.traits.egg.M, '(수탉) 청란 유전자 보유'), 1);
});

test('확률 합은 1', () => {
  const r = cross(BREEDS['silkie-blue'].g, BREEDS['barred-rock'].g, { top: 1e6 });
  for (const t of Object.values(r.traits)) near(t.all.reduce((a, x) => a + x.p, 0), 1);
});
