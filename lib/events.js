// 시즌 종목 저장 (운영자만 수정). KV 'events' 한 키.
import { EVENTS, WELFARE, ranking, stateCup, phaseOf } from '../site/game/events.js';
import { REGIONS } from '../site/game/regions.js';

const STATES = new Set(REGIONS.us.areas.map((a) => a.id));
export class EventError extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const dateOk = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const num = (v, max) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.min(Math.max(+v, 0), max));

export function sanitizeEvent(e) {
  if (!EVENTS[e.type]) throw new EventError('bad_type');
  const opens = dateOk(e.opens), closes = dateOk(e.closes);
  if (!opens || !closes || closes < opens) throw new EventError('bad_dates');
  const seen = new Set();
  const entrants = (Array.isArray(e.entrants) ? e.entrants : []).slice(0, 16).filter((x) => {
    const ok = typeof x.bird === 'string' && /^[0-9a-f]{16}$/.test(x.bird) && STATES.has(x.state) && !seen.has(x.bird);
    if (ok) seen.add(x.bird);
    return ok;
  }).map((x) => ({ bird: x.bird, state: x.state }));
  if (entrants.length < 2) throw new EventError('need_two_entrants');
  const max = e.type === 'show' ? 100 : 100000;
  const results = {};
  for (const x of entrants) {
    const r = e.results?.[x.bird];
    if (!r) continue;
    const v = num(r.value, max);
    results[x.bird] = { value: v == null ? null : Math.round(v * 10) / 10, days: num(r.days, 400), note: str(r.note, 120) || null };
  }
  return {
    id: typeof e.id === 'string' && /^[a-z0-9-]{3,24}$/.test(e.id) ? e.id : `e${crypto.randomUUID().slice(0, 8)}`,
    type: e.type, title: str(e.title, 120), opens, closes, entrants, results,
    status: e.status === 'done' ? 'done' : 'open',
    doneAt: e.status === 'done' ? dateOk(e.doneAt) || null : null, // 결과 발표일 (결과 숏폼이 그 주에 나간다)
    poll: typeof e.poll === 'string' && /^[a-z0-9-]{3,24}$/.test(e.poll) ? e.poll : null,
    video: typeof e.video === 'string' && /^[A-Za-z0-9_-]{11}$/.test(e.video) ? e.video : null, // 실제 촬영 영상 (유튜브 id)
  };
}

export const getEvents = async (env) => (await env.STATE.get('events', 'json')) || [];
export async function saveEvents(env, list) {
  const out = (Array.isArray(list) ? list : []).slice(0, 100).map(sanitizeEvent);
  await env.STATE.put('events', JSON.stringify(out));
  return out;
}
export async function eventsView(env, now = Date.now()) {
  const date = new Date(now).toISOString().slice(0, 10);
  const list = await getEvents(env);
  return {
    events: list.map((e) => ({ ...e, phase: phaseOf(e, date), ranking: ranking(e), welfare: WELFARE[e.type] })),
    cup: stateCup(list),
  };
}
