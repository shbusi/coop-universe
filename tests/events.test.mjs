import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ranking, stateCup, value, phaseOf, EVENT_TYPES, WELFARE } from '../site/game/events.js';
import { saveEvents, eventsView, EventError } from '../lib/events.js';

const kv = () => { const m = new Map(); return { get: async (k, t) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => m.set(k, v) }; };
const B = (n) => String(n).repeat(16).slice(0, 16);
const ev = (type, results, extra = {}) => ({ id: `t-${type}`, type, opens: '2026-03-01', closes: '2026-03-28', status: 'done',
  entrants: [{ bird: B(1), state: 'OH' }, { bird: B(2), state: 'MI' }, { bird: B(3), state: 'IA' }, { bird: B(4), state: 'RI' }], results, ...extra });

test('네 종목 모두 복지 규칙이 있다', () => {
  assert.deepEqual(EVENT_TYPES, ['laying', 'crowing', 'agility', 'show']);
  for (const t of EVENT_TYPES) assert.ok(WELFARE[t].length >= 3);
});

test('산란은 하루 평균으로 겨룬다 (출전 일수가 달라도 공정)', () => {
  assert.equal(value('laying', { value: 20, days: 25 }), 0.8);
  const r = ranking(ev('laying', { [B(1)]: { value: 24, days: 28 }, [B(2)]: { value: 21, days: 21 }, [B(3)]: { value: 20, days: 28 } }));
  assert.deepEqual(r.map((x) => [x.state, x.rank]), [['MI', 1], ['OH', 2], ['IA', 3], ['RI', null]]);
});

test('장애물은 낮을수록 · 동점은 같은 순위', () => {
  const r = ranking(ev('agility', { [B(1)]: { value: 31.5 }, [B(2)]: { value: 28 }, [B(3)]: { value: 28 }, [B(4)]: { value: null, note: 'opted out' } }));
  assert.deepEqual(r.map((x) => [x.state, x.rank]), [['MI', 1], ['IA', 1], ['OH', 3], ['RI', null]]);
});

test('주 컵: 10 · 6 · 4 + 출전 1점', () => {
  const cup = stateCup([
    ev('crowing', { [B(1)]: { value: 40 }, [B(2)]: { value: 33 }, [B(3)]: { value: 12 }, [B(4)]: { value: 9 } }),
    ev('show', { [B(1)]: { value: 88 }, [B(2)]: { value: 91 } }),
    { ...ev('laying', {}), status: 'open' }, // 진행 중 종목은 제외
  ]);
  assert.deepEqual(cup.map((c) => [c.state, c.points, c.golds]), [['MI', 18, 1], ['OH', 18, 1], ['IA', 6, 0], ['RI', 2, 0]]); // 기권 · 기록 없음도 출전 1점 (거부해도 불이익 없음);
});

test('저장 검사: 종목 · 날짜 · 출전 2마리 이상 · 품평 100점 상한', async () => {
  const env = { STATE: kv() };
  await assert.rejects(saveEvents(env, [{ ...ev('fight', {}) }]), (e) => e instanceof EventError && e.code === 'bad_type');
  await assert.rejects(saveEvents(env, [{ ...ev('show', {}), entrants: [{ bird: B(1), state: 'OH' }] }]), /need_two_entrants/);
  const [s] = await saveEvents(env, [{ ...ev('show', { [B(1)]: { value: 140 } }), id: undefined, status: 'open' }]);
  assert.match(s.id, /^e[0-9a-f]{8}$/);
  assert.equal(s.results[B(1)].value, 100);
  const v = await eventsView(env, Date.parse('2026-03-10T00:00:00Z'));
  assert.equal(v.events[0].phase, 'live');
  assert.equal(phaseOf(s, '2026-04-01'), 'judging');
});

// ── 이야기 엔진 · API 연결
import { episodes, videoMeta, beatText } from '../site/game/story.js';
import fs from 'node:fs';
import en from '../site/i18n/en.js';
import ko from '../site/i18n/ko.js';

const view = JSON.parse(fs.readFileSync(new URL('./fixtures/twin-view.json', import.meta.url)));
const ids = view.birds.slice(0, 3).map((b) => b.id);
const evs = (status) => ({ events: [{ id: 'e1234abcd', type: 'laying', title: '', opens: view.today, closes: view.today, status, doneAt: null,
  entrants: [{ bird: ids[0], state: 'OH' }, { bird: ids[1], state: 'MI' }, { bird: ids[2], state: 'RI' }],
  results: status === 'done' ? { [ids[0]]: { value: 20, days: 10 }, [ids[1]]: { value: 24, days: 10 }, [ids[2]]: { value: 5, days: 5 } } : {} }], cup: [] });

test('event-open short: hook, entrants, ask; English and Korean titles', () => {
  const ep = episodes(view, { events: evs('open') });
  const s = ep.shorts.find((p) => p.id === 'event-open-e1234abcd');
  assert.ok(s, 'open short exists');
  assert.ok(s.duration >= 10 && s.duration <= 25, `duration ${s.duration}`);
  const podium = s.beats.find((b) => b.scene === 'podium');
  assert.equal(podium.rows.length, 3);
  assert.equal(podium.reveal, false);
  const m = videoMeta(s, en);
  assert.match(m.title, /Egg-Laying Contest: 3 birds, 3 states/);
  assert.match(m.description, /ep:event-open-e1234abcd/);
  assert.match(videoMeta(s, ko, { fallback: en }).title, /산란 대회/);
});

test('event-result short: podium in rank order and winner by per-day rate', () => {
  const ep = episodes(view, { events: evs('done') });
  const s = ep.shorts.find((p) => p.id === 'event-result-e1234abcd');
  assert.ok(s);
  const podium = s.beats.find((b) => b.scene === 'podium');
  assert.deepEqual(podium.rows.map((r) => r.state), ['MI', 'OH', 'RI']);
  const win = s.beats.find((b) => b.key === 'ev.rWin');
  assert.match(beatText(en, win, en), /for Michigan/);
  assert.match(videoMeta(s, en).title, /Michigan takes it/);
  assert.ok(ep.shorts.indexOf(s) === 0, 'results lead the week');
});

test('events API: public GET and owner PUT round-trip', async () => {
  const store = new Map();
  const env = { STATE: { get: async (k, t) => (store.has(k) ? (t === 'json' ? JSON.parse(store.get(k)) : store.get(k)) : null), put: async (k, v) => { store.set(k, v); } } };
  const ops = await import('../functions/api/ops/events.js');
  const pub = await import('../functions/api/events.js');
  const bad = await ops.onRequestPut({ env, request: new Request('http://x', { method: 'PUT', body: JSON.stringify([{ type: 'fight', opens: '2026-12-01', closes: '2026-12-02', entrants: [] }]) }) });
  assert.equal(bad.status, 400);
  const ok = await ops.onRequestPut({ env, request: new Request('http://x', { method: 'PUT', body: JSON.stringify(evs('done').events) }) });
  assert.equal(ok.status, 200);
  const j = await (await pub.onRequestGet({ env })).json();
  assert.equal(j.events[0].phase, 'done');
  assert.deepEqual(j.cup.map((c) => c.state), ['MI', 'OH', 'RI']);
});
