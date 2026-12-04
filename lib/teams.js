// 팀(주) 참여 수와 주별 기록. 저장하는 것은 주별 숫자뿐 — 누가 어느 주인지는 저장하지 않는다.
// 남용 방지: IP + 날짜의 해시를 하루만 보관하고, 하루 3번까지만 바꿀 수 있다.
// KV 는 원자적 증가가 없어 동시에 누르면 드물게 1이 빠질 수 있다 (재미용 숫자라 허용).
import { REGIONS } from '../site/game/regions.js';
import { season, rivalryOf, standings, bracket } from '../site/game/states.js';

const IDS = new Set(REGIONS.us.areas.map((a) => a.id));
export const JOINS_PER_DAY = 3;
export class TeamError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const today = (now) => new Date(now).toISOString().slice(0, 10);

export async function readTeams(env) {
  return (await env.STATE.get('teams', 'json')) || {};
}

export async function join(env, { area, prev = null, ip = '' }, now = Date.now()) {
  if (!IDS.has(area)) throw new TeamError('bad_area', 400);
  if (prev != null && !IDS.has(prev)) prev = null;
  if (prev === area) return readTeams(env);
  const key = `tj:${(await sha(`${env.TEAM_SALT || 'coop-universe'}:${ip}:${today(now)}`)).slice(0, 32)}`;
  const used = Number(await env.STATE.get(key)) || 0;
  if (used >= JOINS_PER_DAY) throw new TeamError('too_many', 429);
  await env.STATE.put(key, String(used + 1), { expirationTtl: 86400 });
  const teams = await readTeams(env);
  teams[area] = (teams[area] || 0) + 1;
  if (prev && teams[prev] > 0) teams[prev] -= 1;
  await env.STATE.put('teams', JSON.stringify(teams));
  return teams;
}

/** 공동 닭장이 생기면 부화가 끝날 때마다 부른다: 그 주의 시즌 합계에 더한다 */
export async function recordHatch(env, area, { eggsSet, hatched, rare = 0, meanF = 0 }, date) {
  if (!IDS.has(area)) throw new TeamError('bad_area', 400);
  const key = `stateStats:${season(date).year}`;
  const all = (await env.STATE.get(key, 'json')) || {};
  const a = all[area] || { coops: 0, eggsSet: 0, hatched: 0, chicks: 0, rare: 0, sumF: 0 };
  a.eggsSet += eggsSet; a.hatched += hatched; a.chicks += hatched; a.rare += rare; a.sumF += meanF * hatched;
  all[area] = a;
  await env.STATE.put(key, JSON.stringify(all));
  return a;
}

export async function statesView(env, now = Date.now()) {
  const date = today(now);
  const se = season(date);
  const teams = await readTeams(env);
  const raw = (await env.STATE.get(`stateStats:${se.year}`, 'json')) || {};
  const aggs = Object.fromEntries(Object.entries(raw).map(([id, a]) => [id, { coops: Math.max(a.coops || 0, teams[id] || 0), eggsSet: a.eggsSet, hatched: a.hatched,
    chicks: a.chicks, rare: a.rare, meanF: a.chicks ? a.sumF / a.chicks : 0 }]));
  const table = standings(aggs);
  const seeds = (await env.STATE.get(`seeds:${se.year}`, 'json')) || null;
  const weekly = (await env.STATE.get(`weekly:${se.year}`, 'json')) || [];
  return {
    date, season: se, rivalry: rivalryOf(date), teams,
    total: Object.values(teams).reduce((s, n) => s + n, 0),
    standings: table,
    bracket: seeds ? bracket(seeds, weekly) : null,
  };
}
