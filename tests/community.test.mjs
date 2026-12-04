import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveCommunity, getCommunity, vote, suggestName, nameQueue, predict, guessSummary, resolveGuesses, sharpStates,
  parseComment, importComments, communityView, pairCheck, CommError } from '../lib/community.js';

const kv = () => {
  const m = new Map();
  return { m, get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { m.set(k, String(v)); } };
};
const NOW = Date.parse('2026-12-04T12:00:00Z');
const poll = (o = {}) => ({ id: 'pick-1', kind: 'pair', opens: '2026-12-01', closes: '2026-12-07',
  options: [{ label: 'Blue × Blue', sire: 'blue-orpington', dam: 'blue-orpington' }, { label: 'Silkie × Cheonggye', sire: 'silkie-white', dam: 'cheonggye' }], ...o });
const incubating = [{ batch: 'aaaaaaaaaaaaaaaa', day: 10, of: 21, due: '2026-12-15', eggsSet: 12, fertile: 10 }];

test('짝짓기 후보는 복지 기준을 통과해야 저장된다', async () => {
  assert.equal(pairCheck({ sire: 'frizzle', dam: 'frizzle' }), 'frizzle');
  assert.equal(pairCheck({ sire: 'australorp', dam: 'australorp', relation: 'full' }), 'inbreeding');
  assert.equal(pairCheck({ sire: 'australorp', dam: 'australorp', relation: 'cousin' }), null);
  const env = { STATE: kv() };
  await assert.rejects(saveCommunity(env, { polls: [poll({ options: [{ label: 'x', sire: 'frizzle', dam: 'frizzle' }, { label: 'y', sire: 'wild', dam: 'wild' }] })] }), /pair_frizzle/);
  await assert.rejects(saveCommunity(env, { polls: [poll({ closes: '2026-11-01' })] }), /bad_dates/);
  const c = await saveCommunity(env, { polls: [poll()], adoptions: { '0123456789abcdef': { state: 'OH', name: 'Buckeye Betty' }, bad: { state: 'OH' } } });
  assert.deepEqual(c.polls[0].options.map((o) => o.id), ['A', 'B']);
  assert.deepEqual(Object.keys(c.adoptions), ['0123456789abcdef']);
});

test('투표: 한 IP 한 번 · 주별 집계 · 마감', async () => {
  const env = { STATE: kv() };
  await saveCommunity(env, { polls: [poll()] });
  await vote(env, { poll: 'pick-1', option: 'A', state: 'OH', ip: '1' }, NOW);
  await vote(env, { poll: 'pick-1', option: 'B', state: 'MI', ip: '2' }, NOW);
  const t = await vote(env, { poll: 'pick-1', option: 'A', state: 'OH', ip: '3' }, NOW);
  assert.deepEqual(t.counts, { A: 2, B: 1 });
  assert.deepEqual(t.byState.OH, { A: 2 });
  await assert.rejects(vote(env, { poll: 'pick-1', option: 'A', ip: '1' }, NOW), (e) => e.code === 'already_voted');
  await assert.rejects(vote(env, { poll: 'pick-1', option: 'Z', ip: '9' }, NOW), (e) => e.code === 'bad_option');
  await assert.rejects(vote(env, { poll: 'pick-1', option: 'A', ip: '8' }, Date.parse('2026-12-09T00:00:00Z')), (e) => e.code === 'poll_closed');
  assert.ok(![...env.STATE.m.keys()].some((k) => /:(1|2|3)$/.test(k)));
});

test('이름 제안: 형식 검사 · 중복 제거 · 하루 3번', async () => {
  const env = { STATE: kv() };
  await saveCommunity(env, { polls: [poll({ id: 'name-1', kind: 'name', options: [{ label: 'Pepper' }, { label: 'Nugget' }] })] });
  await assert.rejects(suggestName(env, { poll: 'name-1', name: '<script>', ip: 'a' }, NOW), /bad_name/);
  await suggestName(env, { poll: 'name-1', name: 'Buckeye Betty', state: 'OH', ip: 'a' }, NOW);
  await suggestName(env, { poll: 'name-1', name: 'buckeye betty', ip: 'a' }, NOW);
  await suggestName(env, { poll: 'name-1', name: 'Ñandú', ip: 'a' }, NOW);
  await assert.rejects(suggestName(env, { poll: 'name-1', name: 'Four', ip: 'a' }, NOW), (e) => e.status === 429);
  assert.deepEqual((await nameQueue(env, 'name-1')).map((x) => x.name), ['Buckeye Betty', 'Ñandú']);
});

test('부화 예상: 집계 · 요약 · 주별 정확도', async () => {
  const env = { STATE: kv() };
  const b = 'aaaaaaaaaaaaaaaa';
  const g = [['OH', 9], ['OH', 8], ['OH', 9], ['MI', 5], ['MI', 6], ['MI', 4], ['TX', 9]];
  for (const [i, [s, k]] of g.entries()) await predict(env, { batch: b, guess: k, state: s, ip: String(i) }, incubating, NOW);
  await assert.rejects(predict(env, { batch: b, guess: 7, ip: '0' }, incubating, NOW), (e) => e.code === 'already_guessed');
  await assert.rejects(predict(env, { batch: b, guess: 11, ip: 'z' }, incubating, NOW), (e) => e.code === 'bad_guess'); // 유정란 10개 초과
  const s = guessSummary(await (await import('../lib/community.js')).guesses(env, b), 9);
  assert.equal(s.mode, 9);
  assert.ok(Math.abs(s.exact - 3 / 7) < 1e-9);
  assert.equal(s.states[0].state, 'OH');
  assert.equal(s.states.at(-1).qualified, false); // TX 1명
  const r = await resolveGuesses(env, b, 9, '2026-12-15');
  assert.equal(r.accuracy.OH.n, 3);
  await assert.rejects(resolveGuesses(env, b, 9, '2026-12-15'), /already_resolved/);
  assert.deepEqual(sharpStates({ OH: { n: 6, sumErr: 3 }, MI: { n: 6, sumErr: 20 }, TX: { n: 1, sumErr: 0 } }).map((x) => x.state), ['OH', 'MI']);
});

test('댓글 파싱 · 가져오기 (작성자당 한 번)', async () => {
  assert.deepEqual(parseComment('Go Buckeyes! #OH B', 'vote'), { state: 'OH', value: 'B' });
  assert.deepEqual(parseComment('#tx 9 chicks for sure', 'guess'), { state: 'TX', value: 9 });
  assert.deepEqual(parseComment('A all the way', 'vote'), { state: null, value: 'A' });
  assert.equal(parseComment('love this', 'vote'), null);
  assert.equal(parseComment('#ZZ 7', 'guess').state, null);
  const env = { STATE: kv() };
  await saveCommunity(env, { polls: [poll()] });
  const items = [{ author: 'UC1', text: '#OH A' }, { author: 'UC1', text: '#OH B' }, { author: 'UC2', text: 'B please #MI' }, { author: 'UC3', text: 'cute' }];
  assert.equal((await importComments(env, { poll: 'pick-1' }, items, [], NOW)).added, 2);
  const v = await communityView(env, incubating, [], NOW);
  assert.deepEqual(v.polls[0].tally, { total: 2, comments: 2 }); // 진행 중: 수만
  assert.equal((await importComments(env, { batch: incubating[0].batch }, [{ author: 'UC9', text: '#IA 7' }], incubating, NOW)).added, 1);
});

test('공개 보기: 마감 후 승자와 그 승자를 가장 많이 고른 주', async () => {
  const env = { STATE: kv() };
  await saveCommunity(env, { polls: [poll()] });
  for (const [i, [o, s]] of [['B', 'IA'], ['B', 'IA'], ['A', 'OH']].entries()) await vote(env, { poll: 'pick-1', option: o, state: s, ip: String(i) }, NOW);
  const open = await communityView(env, [], [], NOW);
  assert.equal(open.polls[0].phase, 'open');
  assert.equal(open.polls[0].winner, null); // 진행 중에는 승자를 밝히지 않는다
  const later = await communityView(env, [], [], Date.parse('2026-12-09T00:00:00Z'));
  assert.equal(later.polls[0].winner, 'B');
  assert.equal(later.polls[0].winnerTopState, 'IA');
  assert.deepEqual(later.polls[0].tally.counts, { B: 2, A: 1 });
});

test('새 투표에는 id 가 붙는다 (id 없이 저장해도)', async () => {
  const env = { STATE: kv() };
  const p = poll(); delete p.id;
  const c = await saveCommunity(env, { polls: [p, { ...p }] });
  assert.match(c.polls[0].id, /^p[0-9a-f]{8}$/);
  assert.notEqual(c.polls[0].id, c.polls[1].id);
});
