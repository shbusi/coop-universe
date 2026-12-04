// POST /api/community/vote · /name · /guess — 같은 출처에서만, 작은 본문만
import { json } from '../../../lib/auth.js';
import { vote, suggestName, predict, CommError } from '../../../lib/community.js';
import { readSmall } from '../pay/order.js';
import { twinParts } from '../community.js';

const ACTIONS = {
  vote: (env, b, ip) => vote(env, { poll: String(b.poll || ''), option: String(b.option || ''), state: b.state, ip }),
  name: (env, b, ip) => suggestName(env, { poll: String(b.poll || ''), name: b.name, state: b.state, ip }),
  guess: async (env, b, ip) => predict(env, { batch: String(b.batch || ''), guess: b.guess, state: b.state, ip }, (await twinParts(env)).incubating),
};

export function handler(action) {
  return async ({ request, env }) => {
    try {
      const body = await readSmall(request);
      const r = await ACTIONS[action](env, body, request.headers.get('cf-connecting-ip') || '');
      // 진행 중 투표는 결과를 돌려주지 않는다 (먼저 투표한 사람이 흐름을 보고 따라가지 않게) — 예상은 분포만
      return json(action === 'vote' ? { ok: true, total: r.total } : action === 'guess' ? { ok: true, total: r.total } : r);
    } catch (e) {
      return json({ error: e.code || 'server' }, e instanceof CommError ? e.status : e.status || 500);
    }
  };
}
