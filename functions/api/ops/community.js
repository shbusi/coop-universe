// 운영자: 투표 · 입양 저장, 이름 제안 대기열, 집계, 예상 확정 (/api/ops 아래라 로그인 필요)
import { json } from '../../../lib/auth.js';
import { getCommunity, saveCommunity, nameQueue, tally, resolveGuesses, CommError } from '../../../lib/community.js';
import { twinParts } from '../community.js';

export async function onRequestGet({ env }) {
  const c = await getCommunity(env);
  const { tw } = await twinParts(env);
  const extra = Object.fromEntries(await Promise.all(c.polls.map(async (p) => [p.id, { tally: await tally(env, p.id), names: p.kind === 'name' ? await nameQueue(env, p.id) : [] }])));
  return json({ ...c, extra, twin: { incubating: tw.incubating, birds: tw.birds.map((b) => ({ id: b.id, name: b.name, breed: b.breed, hatchDate: b.hatchDate })),
    hatched: tw.events.filter((e) => e.type === 'hatch') } });
}

export async function onRequestPut({ request, env }) {
  try {
    const text = await request.text();
    if (text.length > 200000) return json({ error: 'too_large' }, 413);
    return json(await saveCommunity(env, JSON.parse(text)));
  } catch (e) {
    return json({ error: e.code || e.message }, e.status || 400);
  }
}

// POST { batch, actual } — 부화가 끝난 배치의 예상을 확정해 주별 정확도에 더한다
export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json();
    if (!Number.isInteger(b.actual) || b.actual < 0) throw new CommError('bad_actual');
    return json(await resolveGuesses(env, String(b.batch || ''), b.actual, new Date().toISOString().slice(0, 10)));
  } catch (e) {
    return json({ error: e.code || e.message }, e.status || 400);
  }
}
