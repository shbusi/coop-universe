import { test } from 'node:test';
import assert from 'node:assert/strict';
import { view } from './story-fixture.mjs';
import { moments, episodes, isoWeek, videoMeta, epIdFrom, beatText, RARE_ODDS } from '../site/game/story.js';
import { BREEDS, surprises } from '../site/game/genetics.js';
import en from '../site/i18n/en.js';
import ko from '../site/i18n/ko.js';

const v = await view();

test('ISO 주차', () => {
  assert.equal(isoWeek('2026-12-03'), '2026-W49');
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
  assert.equal(isoWeek('2026-01-01'), '2026-W01');
});

test('이번 주 순간: 부화 결과 · 검란 · 카운트다운', () => {
  const mo = moments(v);
  const hatch = mo.list.find((m) => m.kind === 'hatch');
  assert.equal(hatch.n, 12); assert.equal(hatch.k, 9);
  assert.equal(hatch.expected, 10); // round(12 × 0.85)
  assert.equal(hatch.verdict, 'under');
  assert.ok(mo.list.some((m) => m.kind === 'candle'));
  const c = mo.list.find((m) => m.kind === 'count');
  assert.equal(c.left, 3); // 11-15 + 21 = 12-06
  assert.equal(mo.next.due, '2026-12-06');
  for (const m of mo.list.filter((x) => x.kind === 'rare')) assert.equal(m.odds, RARE_ODDS[m.bird.traits.rarity]);
});

test('숏폼은 질문으로 시작해 다음 고리로 끝나고 짧다', () => {
  const { shorts } = episodes(v);
  assert.ok(shorts.length >= 3);
  for (const s of shorts) {
    assert.equal(s.fmt, 'short');
    assert.equal(s.beats[0].scene, 'hook');
    assert.ok(s.beats[0].dur <= 3, '첫 장면은 3초 안');
    assert.ok(s.duration >= 10 && s.duration <= 30, `${s.id} ${s.duration}s`);
    assert.ok(['loop', 'ask'].includes(s.beats.at(-1).scene));
  }
  assert.equal(new Set(shorts.map((s) => s.id)).size, shorts.length);
});

test('롱폼: 챕터 3개 이상 · 각 10초 이상 · 0:00 시작 · 다음 주 고리로 끝', () => {
  const { long } = episodes(v);
  assert.ok(long);
  assert.equal(long.id, 'week-2026-W49');
  assert.equal(long.chapters[0].start, 0);
  assert.ok(long.chapters.length >= 3);
  for (const c of long.chapters) assert.ok(c.dur >= 10, c.key);
  assert.equal(long.chapters.at(-1).key, 'story.chNext');
  assert.ok(long.duration > 60);
});

test('아무 일도 없는 주에는 롱폼을 만들지 않는다', () => {
  const quiet = { ...v, events: [], incubating: [], birds: v.birds.map((b) => ({ ...b, hatchDate: '2025-01-01' })) };
  const e = episodes(quiet);
  assert.equal(e.shorts.length, 0);
  assert.equal(e.long, null);
});

test('메타데이터: 제목 길이 · 꺾쇠 없음 · 숏츠 태그 · 챕터 · ep 꼬리표', () => {
  const { shorts, long } = episodes(v);
  for (const p of [...shorts, long]) {
    const m = videoMeta(p, en, { site: 'https://example.org' });
    assert.ok(m.title.length <= 100 && !/[<>]/.test(m.title), m.title);
    assert.equal(epIdFrom(m.description), p.id);
    assert.ok(!/\{\w+\}/.test(m.title + m.description), `자리표시자 남음: ${m.title}`);
    if (p.fmt === 'short') assert.match(m.title, /#Shorts$/);
  }
  const lm = videoMeta(long, en, { site: 'https://example.org' });
  assert.match(lm.description, /^0:00 This week$/m);
  assert.match(lm.title, /^Twin Farm W49: /);
});

test('한국어 문구 · 엔진 라벨 번역', () => {
  const s = episodes(v).shorts.find((x) => x.kind === 'hatch');
  assert.equal(beatText(ko, s.beats[0], en), '알 12개. 21일. 몇 마리가 나올까?');
  const b = { key: 'story.rareReveal', params: { rarity: 'rare', pattern: '점박이', temper: '대장' } };
  assert.equal(beatText(en, b), 'Rare · Spotted · Boss');
});

test('숨은 유전자: 블루 × 블루 → 블랙 · 스플래시', () => {
  const s = surprises(BREEDS['blue-orpington'].g, BREEDS['blue-orpington'].g);
  const colors = s.filter((x) => x.trait === 'color');
  assert.equal(colors.length, 2);
  for (const c of colors) assert.ok(Math.abs(c.p - 0.25) < 1e-9);
  assert.deepEqual(surprises(BREEDS.australorp.g, BREEDS.australorp.g), []);
});

test('주(州) 이야기: 시리즈 51편 · 품종 주가 먼저 · 모집 · 라이벌 · 순위', async () => {
  const { stateShorts, stateSeries } = await import('../site/game/story.js');
  const series = stateSeries(2026);
  assert.equal(series.length, 51);
  assert.equal(new Set(series.map((p) => p.id)).size, 51);
  assert.ok(series.slice(0, 9).every((p) => p.beats.some((b) => b.key === 'states.sRevealBreed')));
  const ak = series.find((p) => p.id === 'state-AK');
  assert.match(ak.beats[0].params.h, /^\d+\.\d$/);
  assert.ok(Number(ak.beats[0].params.h) < 7); // 주노의 동지 낮 길이
  for (const p of series) {
    const m = videoMeta(p, en, { site: 'https://example.org' });
    assert.ok(!/\{\w+\}/.test(m.title + m.description), m.title);
  }
  const st = { total: 5, teams: { OH: 3, MI: 2 }, rivalry: ['OH', 'MI'],
    standings: ['RI', 'DE', 'OH'].map((id, i) => ({ id, qualified: true, score: 900 - i * 10, coops: 3 })) };
  const s = stateShorts(st, '2026-W49');
  assert.deepEqual(s.map((p) => p.kind), ['teams', 'rival', 'top']);
  assert.equal(s[0].hook.params.n, 49);
  assert.equal(stateShorts({ total: 0, teams: {}, rivalry: ['OH', 'MI'], standings: [] }, 'W').length, 0);
  const e = episodes(v, { states: st });
  assert.ok(e.long.chapters.some((c) => c.key === 'states.chStates'));
});

test('시청자 참여: 질문 숏폼 · 결과 숏폼 · 부화 예상 장면 · 롱폼 챕터', async () => {
  const hatchBatch = v.events.find((e) => e.type === 'hatch').batch;
  const community = {
    polls: [
      { id: 'pick-2', kind: 'pair', title: '', phase: 'open', opens: '2026-12-01', closes: '2026-12-07', status: 'open',
        options: [{ id: 'A', label: 'Blue × Blue' }, { id: 'B', label: 'Silkie × Cheonggye' }], tally: { total: 40 }, winner: null },
      { id: 'name-1', kind: 'name', title: '', phase: 'done', opens: '2026-11-20', closes: '2026-11-30', status: 'done', doneAt: '2026-12-02',
        options: [{ id: 'A', label: 'Pepper' }, { id: 'B', label: 'Buckeye Betty' }], tally: { counts: { A: 10, B: 30 }, total: 40 }, winner: 'B', winnerTopState: 'OH' },
    ],
    predictions: { [hatchBatch]: { total: 25, mode: 10, exact: 0.12, states: [{ state: 'IA', qualified: true }] } },
  };
  const e = episodes(v, { community });
  const ask = e.shorts.find((p) => p.kind === 'ask'), dec = e.shorts.find((p) => p.kind === 'decided');
  assert.equal(ask.id, 'ask-pick-2');
  assert.equal(dec.id, 'decided-name-1');
  assert.equal(dec.beats[1].params.p, '75%');
  assert.equal(beatText(en, dec.beats[2]), 'Most of those votes came from Ohio.');
  const hatch = e.shorts.find((p) => p.kind === 'hatch');
  assert.ok(hatch.beats.some((b) => b.key === 'comm.gCrowd'));
  assert.equal(beatText(en, hatch.beats.find((b) => b.key === 'comm.gSharp')), 'Sharpest state: Iowa.');
  assert.equal(videoMeta(ask, en).title, 'You decide: Which pairing goes into the incubator next? #Shorts');
  const you = e.long.chapters.find((c) => c.key === 'comm.chYou');
  assert.ok(you);
  assert.equal(you.beats.at(-1).key, 'comm.askVote'); // 결과 먼저, 질문으로 끝
  for (const p of [...e.shorts, e.long]) assert.ok(!/\{\w+\}/.test(videoMeta(p, ko, { fallback: en }).title));
});
