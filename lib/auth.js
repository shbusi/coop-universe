// 세션 쿠키: "<만료시각>.<HMAC>" — 키는 OPS_PASSWORD. 비밀번호를 바꾸면 기존 세션은 모두 무효.
const COOKIE = 'ops_session';
const TTL_SEC = 60 * 60 * 24 * 14;
const enc = new TextEncoder();

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function checkPassword(env, input) {
  if (!env.OPS_PASSWORD || typeof input !== 'string') return false;
  // 길이 누출 없이 비교하기 위해 양쪽을 HMAC 한 뒤 비교
  return safeEqual(await hmac('pw', input), await hmac('pw', env.OPS_PASSWORD));
}

export async function sessionCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + TTL_SEC;
  const value = `${exp}.${await hmac(env.OPS_PASSWORD, String(exp))}`;
  return `${COOKIE}=${value}; Path=/; Max-Age=${TTL_SEC}; HttpOnly; Secure; SameSite=Strict`;
}

export const clearCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export async function isAuthed(request, env) {
  if (!env.OPS_PASSWORD) return false;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]+)`));
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  return safeEqual(m[2], await hmac(env.OPS_PASSWORD, m[1]));
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
