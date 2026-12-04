import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEEDS, ETYMOLOGY, BRANCHES, seedFor } from '../content/karma-sources.js';

test('모든 씨앗에 원문 · 한국어 · 출처 · 라이선스 · 쓰임새가 있다', () => {
  const ids = new Set();
  for (const s of SEEDS) {
    assert.ok(!ids.has(s.id), `중복 id ${s.id}`); ids.add(s.id);
    for (const k of ['tradition', 'lang', 'ref', 'original', 'ko', 'url', 'branch', 'moment']) assert.ok(s[k], `${s.id}.${k}`);
    assert.ok(s.url.startsWith('https://'), s.id);
    assert.ok(s.license && s.license.name && typeof s.license.commercial === 'boolean', `${s.id} license`);
    assert.ok(BRANCHES[s.branch], `${s.id} branch`);
    if (s.parallel) assert.ok(SEEDS.some((x) => x.id === s.parallel && x.parallel === s.id), `${s.id} parallel 짝`);
  }
});

test('비상업 판본은 표시되어 있다 (GRETIL · CBETA)', () => {
  for (const s of SEEDS) if (s.lang === 'sa' || s.lang === 'lzh') assert.equal(s.license.commercial, false, s.id);
});

test('seedFor는 결정적', () => {
  assert.equal(seedFor('lineage', 0).id, seedFor('lineage', 0).id);
  assert.equal(seedFor('nope'), null);
  assert.ok(ETYMOLOGY.length >= 2);
});
