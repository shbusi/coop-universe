// 시청자 참여: 투표(실제 농장에서 실행) · 부화 예상 집계 · 이름 제안 · 입양 · 유튜브 댓글 반영.
// 저장하는 것은 집계 숫자와 주(州)뿐. 중복 방지용 IP · 댓글 작성자는 해시로만, 기간이 지나면 사라진다.
import { REGIONS } from '../site/game/regions.js';
import { BREEDS, cross } from '../site/game/genetics.js';
import { RELATIONS, relationF } from '../site/game/pedigree.js';
import { season } from '../site/game/states.js';

export const KINDS = ['pair', 'name', 'choice'];
export const MAX_OPTIONS = 4;
const STATES = new Set(REGIONS.us.areas.map((a) => a.id));
const KEY = 'community';
export class CommError extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const dateOk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const today = (now) => new Date(now).toISOString().slice(0, 10);
const stateOf = (s) => (STATES.has(s) ? s : null);

/** 짝짓기 후보는 복지 기준을 통과해야 한다: 근교계수 12.5% 미만, 심한 곱슬(F/F) 0% */
export function pairCheck(o) {
  if (!BREEDS[o.sire] || !BREEDS[o.dam]) return 'unknown_breed';
  if (!RELATIONS[o.relation || 'none']) return 'unknown_relation';
  if (relationF(o.relation || 'none') >= 0.125) return 'inbreeding';
  const r = cross(BREEDS[o.sire].g, BREEDS[o.dam].g, { top: 1 });
  if (r.noteCodes.some((n) => n.code === 'ff')) return 'frizzle';
  return null;
}

function sanitizePoll(p) {
  const kind = KINDS.includes(p.kind) ? p.kind : 'choice';
  const options = (Array.isArray(p.options) ? p.options : []).slice(0, MAX_OPTIONS).map((o, i) => {
    const opt = { id: 'ABCD'[i], label: str(o.label, 60) };
    if (kind === 'pair') Object.assign(opt, { sire: str(o.sire, 40), dam: str(o.dam, 40), relation: RELATIONS[o.relation] ? o.relation : 'none' });
    return opt;
  });
  if (options.length < 2) throw new CommError('need_two_options');
  if (kind === 'pair') for (const o of options) { const bad = pairCheck(o); if (bad) throw new CommError(`pair_${bad}`); }
  if (options.some((o) => !o.label)) throw new CommError('empty_label');
  const opens = dateOk(p.opens), closes = dateOk(p.closes);
  if (!opens || !closes || closes < opens) throw new CommError('bad_dates');
  return {
    id: typeof p.id === 'string' && /^[a-z0-9-]{3,24}$/.test(p.id) ? p.id : `p${crypto.randomUUID().slice(0, 8)}`,
    kind, title: str(p.title, 120), options, opens, closes,
    status: ['open', 'done', 'cancelled'].includes(p.status) ? p.status : 'open',
    result: options.some((o) => o.id === p.result) ? p.result : null,
    doneAt: dateOk(p.doneAt) || null, note: str(p.note, 200),
    batch: /^[0-9a-f]{16}$/.test(p.batch || '') ? p.batch : null,
  };
}

export async function getCommunity(env) {
  return (await env.STATE.get(KEY, 'json')) || { polls: [], adoptions: {} };
}
/** 운영자 저장: 투표 목록과 입양 기록 전체 */
export async function saveCommunity(env, input) {
  const polls = (Array.isArray(input.polls) ? input.polls : []).slice(0, 200).map(sanitizePoll);
  const adoptions = {};
  for (const [bird, a] of Object.entries(input.adoptions || {}).slice(0, 500)) {
    if (!/^[0-9a-f]{16}$/.test(bird) || !stateOf(a.state)) continue;
    adoptions[bird] = { state: a.state, name: str(a.name, 20) || null, poll: str(a.poll, 24) || null, date: dateOk(a.date) || null };
  }
  const c = { polls, adoptions };
  await env.STATE.put(KEY, JSON.stringify(c));
  return c;
}

export const pollPhase = (p, date) => (p.status === 'cancelled' ? 'cancelled' : p.status === 'done' ? 'done' : date < p.opens ? 'soon' : date > p.closes ? 'closed' : 'open');

// ── 투표
const emptyTally = () => ({ counts: {}, byState: {}, total: 0, comments: 0 });
export async function tally(env, pollId) { return (await env.STATE.get(`pv:${pollId}`, 'json')) || emptyTally(); }

async function once(env, key, ttlSec) {
  if (await env.STATE.get(key)) return false;
  await env.STATE.put(key, '1', { expirationTtl: Math.max(60, Math.round(ttlSec)) });
  return true;
}

async function addVote(env, poll, opt, state, via) {
  const t = await tally(env, poll.id);
  t.counts[opt] = (t.counts[opt] || 0) + 1;
  if (state) { t.byState[state] ||= {}; t.byState[state][opt] = (t.byState[state][opt] || 0) + 1; }
  t.total += 1;
  if (via === 'comment') t.comments += 1;
  await env.STATE.put(`pv:${poll.id}`, JSON.stringify(t));
  return t;
}

export async function vote(env, { poll: pollId, option, state, ip = '' }, now = Date.now()) {
  const c = await getCommunity(env);
  const poll = c.polls.find((p) => p.id === pollId);
  if (!poll) throw new CommError('no_poll', 404);
  if (pollPhase(poll, today(now)) !== 'open') throw new CommError('poll_closed', 409);
  if (!poll.options.some((o) => o.id === option)) throw new CommError('bad_option');
  const ttl = (Date.parse(poll.closes) - now) / 1000 + 7 * 86400;
  if (!(await once(env, `pvv:${poll.id}:${(await sha(`${env.TEAM_SALT || 'coop'}:${poll.id}:${ip}`)).slice(0, 32)}`, ttl))) throw new CommError('already_voted', 409);
  return addVote(env, poll, option, stateOf(state), 'web');
}

// ── 이름 제안 (운영자가 승인해야 선택지가 된다 — 승인 전에는 공개하지 않는다)
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '\-]{0,19}$/u;
export async function suggestName(env, { poll: pollId, name, state, ip = '' }, now = Date.now()) {
  const c = await getCommunity(env);
  const poll = c.polls.find((p) => p.id === pollId && p.kind === 'name');
  if (!poll || pollPhase(poll, today(now)) !== 'open') throw new CommError('no_poll', 404);
  const n = str(name, 20).replace(/\s+/g, ' ');
  if (!NAME_RE.test(n)) throw new CommError('bad_name');
  const k = `ns:limit:${(await sha(`${env.TEAM_SALT || 'coop'}:${ip}:${today(now)}`)).slice(0, 32)}`;
  const used = Number(await env.STATE.get(k)) || 0;
  if (used >= 3) throw new CommError('too_many', 429);
  await env.STATE.put(k, String(used + 1), { expirationTtl: 86400 });
  const q = (await env.STATE.get(`ns:${poll.id}`, 'json')) || [];
  if (q.length < 300 && !q.some((x) => x.name.toLowerCase() === n.toLowerCase())) q.push({ name: n, state: stateOf(state), at: today(now) });
  await env.STATE.put(`ns:${poll.id}`, JSON.stringify(q));
  return { ok: true };
}
export const nameQueue = async (env, pollId) => (await env.STATE.get(`ns:${pollId}`, 'json')) || [];

// ── 부화 예상 (부화기 배치마다)
const emptyGuess = () => ({ hist: {}, byState: {}, total: 0, comments: 0 });
export async function guesses(env, batch) { return (await env.STATE.get(`pg:${batch}`, 'json')) || emptyGuess(); }
async function addGuess(env, batch, k, state, via) {
  const g = await guesses(env, batch);
  g.hist[k] = (g.hist[k] || 0) + 1;
  if (state) { g.byState[state] ||= {}; g.byState[state][k] = (g.byState[state][k] || 0) + 1; }
  g.total += 1;
  if (via === 'comment') g.comments += 1;
  await env.STATE.put(`pg:${batch}`, JSON.stringify(g));
  return g;
}
/** incubating: twinView 의 부화 중 배치 목록 (마감 전인지 확인용) */
export async function predict(env, { batch, guess, state, ip = '' }, incubating, now = Date.now()) {
  const b = incubating.find((x) => x.batch === batch);
  if (!b || b.day >= b.of) throw new CommError('no_batch', 404);
  const max = b.fertile ?? b.eggsSet ?? 100;
  const k = Number(guess);
  if (!Number.isInteger(k) || k < 0 || k > max) throw new CommError('bad_guess');
  const ttl = (Date.parse(b.due) - now) / 1000 + 30 * 86400;
  if (!(await once(env, `pgv:${batch}:${(await sha(`${env.TEAM_SALT || 'coop'}:${batch}:${ip}`)).slice(0, 32)}`, ttl))) throw new CommError('already_guessed', 409);
  return addGuess(env, batch, k, stateOf(state), 'web');
}

/** 예상 요약: 가장 많은 예상 · 정확히 맞힌 비율 · 주별 평균 오차 (표본 작은 주는 전체 평균 쪽으로) */
export function guessSummary(g, actual = null) {
  const entries = Object.entries(g.hist).map(([k, n]) => [Number(k), n]);
  const mode = entries.sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  const out = { total: g.total, mode, comments: g.comments || 0 };
  if (actual == null || !g.total) return out;
  const err = (hist) => Object.entries(hist).reduce((s, [k, n]) => s + Math.abs(Number(k) - actual) * n, 0);
  const count = (hist) => Object.values(hist).reduce((s, n) => s + n, 0);
  const mean = err(g.hist) / g.total;
  out.exact = (g.hist[actual] || 0) / g.total;
  out.meanError = mean;
  out.states = Object.entries(g.byState).map(([s, h]) => {
    const n = count(h);
    return { state: s, n, error: (err(h) + 5 * mean) / (n + 5), qualified: n >= 3 };
  }).sort((a, b) => b.qualified - a.qualified || a.error - b.error);
  return out;
}

/** 부화가 끝나면 운영자가 한 번 실행: 주별 예상 오차를 시즌 기록에 더한다 */
export async function resolveGuesses(env, batch, actual, date) {
  const doneKey = `pgr:${batch}`;
  if (await env.STATE.get(doneKey)) throw new CommError('already_resolved', 409);
  const s = guessSummary(await guesses(env, batch), actual);
  const key = `accuracy:${season(date).year}`;
  const acc = (await env.STATE.get(key, 'json')) || {};
  for (const st of s.states || []) {
    acc[st.state] ||= { n: 0, sumErr: 0, batches: 0 };
    acc[st.state].n += st.n; acc[st.state].sumErr += st.error * st.n; acc[st.state].batches += 1;
  }
  await env.STATE.put(key, JSON.stringify(acc));
  await env.STATE.put(doneKey, String(actual));
  return { summary: s, accuracy: acc };
}
export function sharpStates(acc) {
  return Object.entries(acc).map(([state, a]) => ({ state, n: a.n, error: a.sumErr / a.n, qualified: a.n >= 5 }))
    .filter((x) => x.qualified).sort((a, b) => a.error - b.error);
}

// ── 유튜브 댓글: "#OH B" (투표) · "#OH 9" (예상). 작성자 채널 id 는 해시로만 중복 확인
const TAG = /#([A-Za-z]{2})\b/;
export function parseComment(text, kind) {
  const t = String(text || '').slice(0, 500);
  const st = (t.match(TAG) || [])[1]?.toUpperCase();
  const rest = t.replace(TAG, ' ');
  if (kind === 'vote') { const m = rest.match(/(?:^|[^A-Za-z])([A-D])(?![A-Za-z])/); return m ? { state: stateOf(st), value: m[1] } : null; }
  const m = rest.match(/(?:^|\D)(\d{1,3})(?!\d)/);
  return m ? { state: stateOf(st), value: Number(m[1]) } : null;
}
/** items: [{ author, text }] — author 는 유튜브 채널 id. target: { poll } 또는 { batch } */
export async function importComments(env, target, items, incubating = [], now = Date.now()) {
  const c = await getCommunity(env);
  let added = 0;
  for (const it of items.slice(0, 500)) {
    const key = `cm:${target.poll || target.batch}:${(await sha(`${env.TEAM_SALT || 'coop'}:${it.author}`)).slice(0, 32)}`;
    if (target.poll) {
      const poll = c.polls.find((p) => p.id === target.poll);
      if (!poll || pollPhase(poll, today(now)) !== 'open') break;
      const v = parseComment(it.text, 'vote');
      if (!v || !poll.options.some((o) => o.id === v.value) || !(await once(env, key, 120 * 86400))) continue;
      await addVote(env, poll, v.value, v.state, 'comment'); added++;
    } else {
      const b = incubating.find((x) => x.batch === target.batch);
      if (!b || b.day >= b.of) break;
      const v = parseComment(it.text, 'guess');
      if (!v || v.value > (b.fertile ?? b.eggsSet ?? 100) || !(await once(env, key, 120 * 86400))) continue;
      await addGuess(env, target.batch, v.value, v.state, 'comment'); added++;
    }
  }
  return { added };
}

/** 공개용: 투표(집계 포함) · 입양 · 예상 요약 · 정확한 주 */
export async function communityView(env, incubating = [], hatched = [], now = Date.now()) {
  const date = today(now);
  const c = await getCommunity(env);
  const polls = await Promise.all(c.polls.filter((p) => p.status !== 'cancelled' && p.opens <= date).map(async (p) => {
    const t = await tally(env, p.id);
    const phase = pollPhase(p, date);
    const leader = Object.entries(t.counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const topState = (opt) => Object.entries(t.byState).map(([s, v]) => [s, v[opt] || 0]).filter((x) => x[1]).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const winner = p.result || (phase !== 'open' ? leader : null);
    // 진행 중에는 참여 수만 공개 — 결과는 마감 후(영상에서) 공개해 쏠림을 막고 궁금증을 남긴다
    const tallyOut = phase === 'open' ? { total: t.total, comments: t.comments } : { counts: t.counts, total: t.total, comments: t.comments };
    return { ...p, phase, tally: tallyOut, winner, winnerTopState: winner ? topState(winner) : null };
  }));
  const pred = {};
  for (const b of incubating) pred[b.batch] = guessSummary(await guesses(env, b.batch));
  for (const h of hatched) pred[h.batch] = guessSummary(await guesses(env, h.batch), h.count);
  const acc = (await env.STATE.get(`accuracy:${season(date).year}`, 'json')) || {};
  return { polls, adoptions: c.adoptions, predictions: pred, sharp: sharpStates(acc).slice(0, 10) };
}
