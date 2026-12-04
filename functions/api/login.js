import { checkPassword, sessionCookie, json } from '../../lib/auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.OPS_PASSWORD) return json({ error: 'OPS_PASSWORD 가 설정되지 않았습니다.' }, 503);
  const body = await request.json().catch(() => ({}));
  if (!(await checkPassword(env, body.password))) {
    await new Promise((r) => setTimeout(r, 800)); // 무차별 대입 완화
    return json({ error: '비밀번호가 올바르지 않습니다.' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(env) });
}
