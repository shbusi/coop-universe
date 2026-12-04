// 이야기 엔진: 트윈 데이터 → 궁금증(열린 고리) → 숏폼 · 롱폼 계획.
// 원칙: 결과보다 질문을 먼저 보여 준다 (예측 → 기다림 → 공개 → 다음 고리).
// 브라우저(/studio)와 Node(렌더 · 업로드 도구)가 같은 파일을 쓴다. 문구는 i18n 사전의 story.* 키.
import { BASE_HATCH } from './pedigree.js';
import { REGIONS } from './regions.js';
import { STATE_BREEDS } from './states.js';
import { daylight, layFactor } from './sky.js';
import { ranking, stateCup } from './events.js';

const DAY = 86400000;
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
// traitsFrom: r < 8 → legendary (8/256), r < 40 → rare (32/256)
export const RARE_ODDS = { legendary: 32, rare: 8 };

/** ISO 주차 'YYYY-Www' */
export function isoWeek(date) {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const w = Math.ceil(((d - Date.UTC(y, 0, 1)) / DAY + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

const beat = (scene, key, params = {}, dur = 2, extra = {}) => ({ scene, key, params, dur, ...extra });

/** 이번 주(to 포함 7일)에 일어난 일과 아직 열려 있는 고리 */
export function moments(view, { to = view.today, days = 7, community = null, events = null } = {}) {
  const from = addDays(to, -(days - 1));
  const inWin = (d) => d && d >= from && d <= to;
  const setCount = new Map(view.events.filter((e) => e.type === 'set').map((e) => [e.batch, e.count]));
  const out = [];
  for (const e of view.events) {
    if (e.type === 'hatch' && inWin(e.date)) {
      const n = setCount.get(e.batch);
      if (!n) continue;
      const expected = Math.round(n * BASE_HATCH);
      out.push({ kind: 'hatch', id: `hatch-${e.batch}`, date: e.date, n, k: e.count, expected, breed: e.breed,
        verdict: e.count > expected ? 'beat' : e.count < expected ? 'under' : 'even', crowd: community?.predictions?.[e.batch] || null });
    }
  }
  for (const b of view.birds) {
    if (!inWin(b.hatchDate) || b.traits.rarity === 'common') continue;
    out.push({ kind: 'rare', id: `rare-${b.id}`, date: b.hatchDate, bird: b, odds: RARE_ODDS[b.traits.rarity] });
  }
  for (const b of view.incubating) {
    const left = b.of - b.day;
    if (b.fertile != null && b.day >= 7 && left > 0) out.push({ kind: 'candle', id: `candle-${b.batch}`, date: to, batch: b, d: b.day });
    if (left >= 1 && left <= 4) out.push({ kind: 'count', id: `count-${b.batch}-${b.due}`, date: to, batch: b, left });
  }
  // 시청자 투표: 이번 주에 열린 질문 · 이번 주에 닫힌 결과
  for (const p of community?.polls || []) {
    if (p.phase === 'open' && p.opens >= from && p.opens <= to) out.push({ kind: 'ask', id: `ask-${p.id}`, date: p.opens, poll: p });
    const end = p.doneAt || p.closes;
    if (p.phase !== 'open' && p.winner && p.tally.counts && end >= from && end <= to) out.push({ kind: 'decided', id: `decided-${p.id}`, date: end, poll: p });
  }
  // 시즌 종목: 이번 주에 시작한 종목(누가 이길까?) · 이번 주에 발표한 결과 (주 컵 포함)
  const evs = events?.events || [];
  for (const ev of evs) {
    if (ev.status !== 'done' && ev.opens >= from && ev.opens <= to) out.push({ kind: 'evopen', id: `event-open-${ev.id}`, date: ev.opens, ev, birds: view.birds });
    const end = ev.doneAt || ev.closes;
    if (ev.status === 'done' && end >= from && end <= to) out.push({ kind: 'evresult', id: `event-result-${ev.id}`, date: end, ev, birds: view.birds, cup: events.cup || stateCup(evs) });
  }
  // 아직 열린 고리: 다음 부화
  const next = [...view.incubating].sort((a, b) => a.due.localeCompare(b.due))[0] || null;
  const rank = { evresult: 0, decided: 1, rare: 2, hatch: 3, evopen: 4, ask: 5, candle: 6, count: 7 };
  out.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.odds || 0) - (a.odds || 0));
  return { from, to, list: out, next };
}

/** 시청자 부화 예상 집계 → 장면 (예상이 있을 때만) */
function crowdBeats(c) {
  if (!c?.total) return [];
  const sharp = (c.states || []).find((x) => x.qualified);
  return [beat('fact', 'comm.gCrowd', { n: c.total, mode: c.mode }, 3),
    ...(c.exact != null ? [beat('fact', 'comm.gExact', { p: `${Math.round(c.exact * 100)}%` }, 2.5)] : []),
    ...(sharp ? [beat('fact', 'comm.gSharp', { s: US.find((a) => a.id === sharp.state)?.name || sharp.state }, 2.5)] : [])];
}

const nextBeat = (next, dur) => (next ? beat('loop', 'story.next', { due: next.due }, dur, { batch: next }) : beat('loop', 'story.nextNone', {}, dur));

/** 숏폼(세로 9:16, 15~25초): 첫 1초 질문 → 짧은 기다림 → 공개 → 다음 고리 */
export function shortPlan(m, next) {
  let beats, title;
  if (m.kind === 'hatch') {
    beats = [beat('hook', 'story.hatchHook', { n: m.n }, 2.5, { egg: true }),
      beat('wait', 'story.wait', { from: 1, to: 21 }, 4),
      beat('reveal', 'story.hatchReveal', { k: m.k, n: m.n }, 3, { big: m.k }),
      beat('verdict', `story.${m.verdict}`, { e: m.expected }, 3),
      ...crowdBeats(m.crowd),
      nextBeat(next, 3)];
    title = { key: 'story.titleHatch', params: { n: m.n } };
  } else if (m.kind === 'ask') {
    const p = m.poll;
    beats = [beat('hook', 'comm.askHook', {}, 2.5, { egg: p.kind === 'pair' }),
      beat('options', p.kind === 'pair' ? 'comm.askPair' : p.kind === 'name' ? 'comm.askName' : 'comm.askChoice', { q: p.title }, 6, { options: p.options }),
      beat('ask', 'comm.askVote', {}, 4.5)];
    title = { key: 'comm.titleAsk', params: { q: { key: `comm.kind.${p.kind}` } } };
  } else if (m.kind === 'decided') {
    const p = m.poll, n = p.tally.total, w = p.options.find((o) => o.id === p.winner);
    const pct = `${Math.round(((p.tally.counts[p.winner] || 0) / Math.max(1, n)) * 100)}%`;
    beats = [beat('hook', 'comm.dHook', {}, 2.5),
      beat('bars', 'comm.dReveal', { w: w.label, p: pct, n }, 6, { options: p.options, counts: p.tally.counts, total: n, winner: p.winner }),
      ...(p.winnerTopState ? [beat('fact', 'comm.dTop', { s: US.find((a) => a.id === p.winnerTopState)?.name || p.winnerTopState }, 3)] : []),
      beat('fact', p.status === 'done' ? 'comm.dDone' : 'comm.dSoon', {}, 3),
      nextBeat(next, 3)];
    title = { key: 'comm.titleDecided', params: {} };
  } else if (m.kind === 'evopen' || m.kind === 'evresult') {
    const ev = m.ev, e = { key: `ev.names.${ev.type}` };
    const bird = (id) => m.birds.find((b) => b.id === id);
    const rows = ranking(ev).map((r) => ({ name: bird(r.bird)?.name || bird(r.bird)?.breed || 'Bird', state: r.state, stateName: nameOf(r.state), rank: r.rank, value: r.value, type: ev.type }));
    const k = new Set(ev.entrants.map((x) => x.state)).size;
    if (m.kind === 'evopen') {
      beats = [beat('hook', 'ev.oHook', { n: ev.entrants.length, k, e }, 3),
        beat('podium', 'ev.oHook', { n: ev.entrants.length, k, e }, 5, { rows: rows.slice(0, 8), reveal: false }),
        beat('fact', `ev.how.${ev.type}`, {}, 4),
        beat('fact', `ev.rules.${ev.type === 'agility' ? 'optOut' : ev.type === 'crowing' ? 'noProvoke' : 'restFirst'}`, {}, 3),
        beat('ask', 'ev.oAsk', {}, 4)];
      title = { key: 'ev.titleOpen', params: { e, n: ev.entrants.length, k } };
    } else {
      const win = rows.find((r) => r.rank === 1);
      const lead = m.cup[0];
      beats = [beat('hook', 'ev.rHook', { e }, 3),
        beat('podium', 'ev.rHook', { e }, 6, { rows: rows.filter((r) => r.rank).slice(0, 3), reveal: true }),
        ...(win ? [beat('fact', 'ev.rWin', { name: win.name, s: win.stateName }, 3.5)] : []),
        ...(lead ? [beat('fact', 'ev.rCup', { s: nameOf(lead.state), p: lead.points }, 3.5)] : []),
        beat('ask', 'states.vAsk', {}, 3)];
      title = { key: 'ev.titleResult', params: { e, s: win?.stateName || '' } };
    }
  } else if (m.kind === 'rare') {
    const tr = m.bird.traits;
    beats = [beat('hook', 'story.rareHook', { n: m.odds }, 2.5, { egg: true }),
      beat('crack', 'story.crack', {}, 3, { egg: true }),
      beat('bird', 'story.rareReveal', { rarity: tr.rarity, pattern: tr.pattern, temper: tr.temper }, 4, { bird: m.bird }),
      beat('proof', 'story.proof', { fp: m.bird.fingerprint.slice(0, 12) }, 3),
      nextBeat(next, 3)];
    title = { key: 'story.titleRare', params: { n: m.odds } };
  } else if (m.kind === 'candle') {
    beats = [beat('hook', 'story.candleHook', { d: m.d }, 2.5, { egg: true, glow: true }),
      beat('wait', 'story.candling', {}, 3, { egg: true, glow: true }),
      beat('reveal', 'story.candleReveal', { f: m.batch.fertile, n: m.batch.eggsSet ?? '?' }, 3.5, { big: m.batch.fertile }),
      beat('loop', 'story.next', { due: m.batch.due }, 3, { batch: m.batch })];
    title = { key: 'story.titleCandle', params: { d: m.d } };
  } else {
    beats = [beat('hook', 'story.countHook', { left: m.left, n: m.batch.eggsSet ?? '?' }, 3, { egg: true }),
      beat('wait', 'story.wait', { from: m.batch.day, to: m.batch.of }, 3),
      beat('ask', 'story.comment', {}, 4)];
    title = { key: 'story.titleCount', params: { left: m.left } };
  }
  return { id: m.id, fmt: 'short', kind: m.kind, title, hook: beats[0], beats, duration: beats.reduce((a, b) => a + b.dur, 0) };
}

/** 롱폼(가로 16:9): 콜드 오픈(결과 없이 질문만) → 농장 → 부화기 → 이번 주 공개들 → 다음 주 고리 */
export function weeklyPlan(view, mo = moments(view), st = null) {
  const top = mo.list[0];
  const chapters = [];
  const ch = (key, beats) => chapters.push({ key, beats, dur: beats.reduce((a, b) => a + b.dur, 0) });
  if (top) ch('story.chOpen', [shortPlan(top, mo.next).hook, beat('tease', 'story.tease', {}, 4)].map((b) => ({ ...b, dur: Math.max(b.dur, 5) })));
  const s = view.stats;
  ch('story.chFarm', [beat('stats', 'story.farmLine', { a: s.birdsAlive, b: Object.keys(s.byBreed).length, r: s.hatchRate == null ? '–' : `${s.hatchRate}%` }, 8, { stats: s }),
    ...view.birds.filter((b) => b.status === 'alive').slice(0, 6).map((b) => beat('bird', 'story.birdLine', { name: b.name || '', breed: b.breed, pattern: b.traits.pattern, temper: b.traits.temper }, 3, { bird: b }))]);
  if (view.incubating.length) ch('story.chIncubator', view.incubating.map((b) => beat('incubator', 'story.incuLine', { n: b.eggsSet ?? '?', day: b.day, of: b.of, due: b.due }, 10, { batch: b })));
  const evm = mo.list.filter((m) => m.kind === 'evopen' || m.kind === 'evresult');
  const yours = mo.list.filter((m) => m.kind === 'decided' || m.kind === 'ask');
  const others = mo.list.filter((m) => !yours.includes(m) && !evm.includes(m));
  const body = (list) => list.flatMap((m) => shortPlan(m, null).beats.filter((b) => b.scene !== 'loop')).map((b) => ({ ...b, dur: b.dur + 1.5 }));
  if (others.length) ch('story.chMoments', body(others));
  // 결과를 먼저, 이번 주 질문을 나중에 (다음 영상으로 이어지는 고리)
  // 종목: 결과 먼저, 새로 시작한 종목은 뒤에 (누가 이길지는 다음 주에)
  if (evm.length) ch('ev.chEvents', body([...evm].sort((a, b) => (a.kind === 'evopen') - (b.kind === 'evopen'))));
  if (yours.length) ch('comm.chYou', body([...yours].sort((a, b) => (a.kind === 'ask') - (b.kind === 'ask'))));
  if (st && st.total > 0) {
    const [a, b] = st.rivalry || [];
    ch('states.chStates', [beat('map', 'states.total', { n: st.total, k: Object.values(st.teams).filter(Boolean).length }, 8, { teams: st.teams }),
      ...(a ? [beat('versus', 'states.vHook', { a: nameOf(a), b: nameOf(b) }, 6, { pair: [[a, st.teams[a] || 0], [b, st.teams[b] || 0]] })] : [])]);
  }
  ch('story.chNext', [nextBeat(mo.next, 6), beat('ask', 'story.comment', {}, 5), beat('end', 'story.cta', {}, 5)]);
  let t = 0;
  for (const c of chapters) { c.start = t; t += c.dur; }
  const week = isoWeek(mo.to);
  return { id: `week-${week}`, fmt: 'long', kind: 'week', week, title: { key: 'story.titleWeek', params: { w: week.slice(-3), hookKey: top ? shortPlan(top, null).title : null } },
    hook: chapters[0].beats[0], chapters, beats: chapters.flatMap((c) => c.beats), duration: t,
    // 유튜브 챕터 조건: 0:00 시작, 3개 이상, 각 10초 이상 — 못 채우면 롱폼을 만들지 않는다 (채우기용 반복 영상 금지)
    worthy: chapters.length >= 3 && chapters.every((c) => c.dur >= 10) && mo.list.length > 0 };
}

// ── 주(州) 이야기: 시리즈 "50개 주" · 빈 주 모집 · 이번 주 라이벌 · 순위
const US = REGIONS.us.areas;
const plan = (id, kind, beats, title) => ({ id, fmt: 'short', kind, title, hook: beats[0], beats, duration: beats.reduce((a, b) => a + b.dur, 0) });

/** 한 주의 숏폼: 그 주에서 만들어진 품종이 있으면 품종, 없으면 그 주 겨울 낮 길이와 산란 */
export function stateShort(area, year = 2026) {
  const f = STATE_BREEDS[area.id];
  if (f) {
    const fact = beat('fact', f.how === 'uncertain' ? 'states.factUncertain' : 'states.factDeveloped', { b: f.breed, s: area.name, y: f.year }, 4.5);
    return plan(`state-${area.id}`, 'state', [
      beat('hook', 'states.sHookBreed', { s: area.name }, 2.5, { egg: true }),
      beat('crack', 'story.crack', {}, 2.5, { egg: true }),
      beat('state', 'states.sRevealBreed', { b: f.breed }, 3, { state: area.id }),
      fact,
      ...(f.symbol ? [beat('fact', 'states.factSymbol', { s: area.name, sym: f.symbol }, 3.5)] : []),
      ...(f.rare ? [beat('fact', 'states.factRare', {}, 2.5)] : []),
      beat('ask', 'states.sAsk', {}, 3)], { key: 'states.titleBreed', params: { s: area.name } });
  }
  const h = daylight(area.lat, area.lon, new Date(Date.UTC(year, 11, 21))).hours;
  const p = layFactor(h).light;
  return plan(`state-${area.id}`, 'state', [
    beat('hook', 'states.sHookLight', { s: area.name, h: h.toFixed(1) }, 3, { state: area.id }),
    beat('wait', 'story.wait', { from: 1, to: 21 }, 3),
    beat('reveal', 'states.sRevealLight', { p: `${Math.round(p * 100)}%` }, 3.5, { big: Math.round(p * 100), suffix: '%' }),
    beat('ask', 'states.sAsk', {}, 3)], { key: 'states.titleLight', params: { s: area.name } });
}
/** 시리즈 순서: 자기 품종이 있는 주부터, 나머지는 이름순 */
export const stateSeries = (year) => [...US].sort((a, b) => !!STATE_BREEDS[b.id] - !!STATE_BREEDS[a.id] || a.name.localeCompare(b.name)).map((a) => stateShort(a, year));

const nameOf = (id) => US.find((a) => a.id === id)?.name || id;
/** st: /api/states 응답 */
export function stateShorts(st, week) {
  const out = [];
  const teams = st.teams || {};
  const empty = US.filter((a) => !teams[a.id]).length;
  if (st.total > 0 && empty > 0) out.push(plan(`teams-${week}`, 'teams', [
    beat('hook', 'states.rHook', { n: empty }, 3),
    beat('map', 'states.total', { n: st.total, k: US.length - empty }, 5, { teams }),
    beat('ask', 'states.rAsk', {}, 3.5)], { key: 'states.titleRecruit', params: { n: empty } }));
  const [a, b] = st.rivalry || [];
  if (a && (teams[a] || teams[b])) out.push(plan(`rival-${week}-${a}-${b}`, 'rival', [
    beat('hook', 'states.vHook', { a: nameOf(a), b: nameOf(b) }, 3),
    beat('versus', 'states.vHook', { a: nameOf(a), b: nameOf(b) }, 4, { pair: [[a, teams[a] || 0], [b, teams[b] || 0]] }),
    beat('ask', 'states.vAsk', {}, 3.5)], { key: 'states.titleVs', params: { a: nameOf(a), b: nameOf(b) } }));
  const q = (st.standings || []).filter((x) => x.qualified);
  if (q.length >= 3) out.push(plan(`top-${week}`, 'top', [
    beat('hook', 'states.tHook', {}, 3),
    beat('wait', 'story.wait', { from: 1, to: 7 }, 2.5),
    beat('table', 'states.tReveal', { a: nameOf(q[0].id), b: nameOf(q[1].id), c: nameOf(q[2].id) }, 5, { rows: q.slice(0, 3).map((x) => [nameOf(x.id), x.score]) }),
    beat('ask', 'states.vAsk', {}, 3)], { key: 'states.titleTop', params: {} }));
  return out;
}

/** 이번 주에 만들 에피소드 전부. opts.states: /api/states 응답 (있으면 주 대항 숏폼 · 롱폼 챕터 추가) */
export function episodes(view, opts = {}) {
  const mo = moments(view, { ...opts, community: opts.community || view.community || null, events: opts.events || view.seasonEvents || null });
  const week = isoWeek(mo.to);
  const shorts = mo.list.map((m) => shortPlan(m, mo.next));
  if (opts.states) shorts.push(...stateShorts(opts.states, week));
  const long = weeklyPlan(view, mo, opts.states);
  return { from: mo.from, to: mo.to, shorts, long: long.worthy ? long : null, series: stateSeries(Number(mo.to.slice(0, 4))) };
}

// ── 문구 · 메타데이터 (사전 dict 는 /i18n/<lang>.js 의 default) ──
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
export function fmt(dict, key, params = {}, fallback = {}) {
  const v = get(dict, key) ?? get(fallback, key);
  if (v == null) return key;
  if (typeof v === 'function') return v(params);
  return String(v).replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
}
/** 한국어 엔진 라벨(무늬 · 기질 · 희귀도)을 사전으로 옮긴다 */
export function localParams(dict, p, fallback = {}) {
  const tw = (k, v) => get(dict, `twin.${k}`)?.[v] ?? get(fallback, `twin.${k}`)?.[v] ?? v;
  const o = { ...p };
  for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && v.key) o[k] = fmt(dict, v.key, v.params || {}, fallback);
  if (p.rarity) o.rarity = tw('rarity', p.rarity);
  if (p.pattern) o.pattern = tw('pattern', p.pattern);
  if (p.temper) o.temper = tw('temper', p.temper);
  return o;
}
export const beatText = (dict, b, fallback) => fmt(dict, b.key, localParams(dict, b.params, fallback), fallback);

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clean = (s) => s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

/** 유튜브 메타데이터. 제목 100자 · 설명 5000자 · 제목에 < > 금지. 설명 끝의 ep: 줄로 중복 업로드를 막는다. */
export function videoMeta(plan, dict, { site = 'https://coop-universe.example', lang = 'en', fallback = {} } = {}) {
  const t = (k, p) => fmt(dict, k, p, fallback);
  const hookTitle = plan.title.params.hookKey ? t(plan.title.params.hookKey.key, plan.title.params.hookKey.params) : '';
  let title = clean(t(plan.title.key, { ...localParams(dict, plan.title.params, fallback), hook: hookTitle }));
  if (plan.fmt === 'short') title = `${title.slice(0, 90)} #Shorts`;
  const lines = [clean(beatText(dict, plan.hook, fallback)), ''];
  if (plan.fmt === 'long') lines.push(...plan.chapters.map((c) => `${clock(c.start)} ${t(c.key)}`), '');
  lines.push(t('story.descData', { url: `${site}/twin` }), t('story.cta', { url: site }), '', `ep:${plan.id}`);
  return {
    title: title.slice(0, 100),
    description: lines.join('\n').slice(0, 4900),
    tags: ['chickens', 'hatching', 'incubator', 'chicken genetics', 'digital twin', 'farm'],
    categoryId: '15', // Pets & Animals
    defaultLanguage: lang,
    defaultAudioLanguage: 'zxx', // 음성 없음
  };
}
export const epIdFrom = (description = '') => (description.match(/^ep:(\S+)$/m) || [])[1] || null;
