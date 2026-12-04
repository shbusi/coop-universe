import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, statesView, recordHatch, JOINS_PER_DAY, TeamError } from '../lib/teams.js';

const kv = () => {
  const m = new Map();
  return { m, get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, v); } };
};
const NOW = Date.parse('2026-12-04T12:00:00Z');

test('참여: 주를 더하고 이전 주를 뺀다 · IP 는 해시로만', async () => {
  const env = { STATE: kv() };
  await join(env, { area: 'OH', ip: '1.2.3.4' }, NOW);
  await join(env, { area: 'OH', ip: '5.6.7.8' }, NOW);
  const t = await join(env, { area: 'MI', prev: 'OH', ip: '1.2.3.4' }, NOW);
  assert.deepEqual(t, { OH: 1, MI: 1 });
  assert.ok(![...env.STATE.m.keys()].some((k) => k.includes('1.2.3.4')));
});

test('하루 횟수 제한 · 잘못된 주', async () => {
  const env = { STATE: kv() };
  for (let i = 0; i < JOINS_PER_DAY; i++) await join(env, { area: i % 2 ? 'TX' : 'OK', prev: i % 2 ? 'OK' : 'TX', ip: 'x' }, NOW);
  await assert.rejects(join(env, { area: 'WY', ip: 'x' }, NOW), (e) => e instanceof TeamError && e.status === 429);
  await assert.rejects(join(env, { area: 'ZZ', ip: 'y' }, NOW), (e) => e.code === 'bad_area');
});

test('주 보기: 시즌 · 라이벌 · 순위', async () => {
  const env = { STATE: kv() };
  for (const ip of ['a', 'b', 'c']) await join(env, { area: 'RI', ip }, NOW);
  await recordHatch(env, 'RI', { eggsSet: 12, hatched: 10, rare: 2, meanF: 0.0625 }, '2026-12-04');
  const v = await statesView(env, NOW);
  assert.equal(v.season.phase, 'pre');
  assert.equal(v.total, 3);
  assert.equal(v.standings[0].id, 'RI');
  assert.equal(v.standings[0].qualified, true);
  assert.equal(v.rivalry.length, 2);
  assert.equal(v.bracket, null);
});
