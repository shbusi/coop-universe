// PayPal 후원 결제 (Orders v2). 금액은 서버에서만 정한다 — 클라이언트가 보낸 금액은 쓰지 않는다.
// 필요한 Worker 비밀값: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET. 선택: PAYPAL_ENV = 'live' (기본 sandbox).

export const CURRENCY = 'USD';
export const TIERS = { seed: '5.00', coop: '15.00', founder: '40.00' };
const BASE = { sandbox: 'https://api-m.sandbox.paypal.com', live: 'https://api-m.paypal.com' };
const ORDER_ID = /^[A-Z0-9]{8,40}$/;

export const payEnv = (env) => (env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox');
export const payEnabled = (env) => Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET);

export function publicConfig(env) {
  return { enabled: payEnabled(env), env: payEnv(env), clientId: payEnabled(env) ? env.PAYPAL_CLIENT_ID : null, currency: CURRENCY, tiers: TIERS };
}

async function accessToken(env, fetchFn) {
  const res = await fetchFn(`${BASE[payEnv(env)]}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`)}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) throw new PayError('auth', res.status);
  return (await res.json()).access_token;
}

export class PayError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

async function call(env, fetchFn, path, body, extraHeaders = {}) {
  const tok = await accessToken(env, fetchFn);
  const res = await fetchFn(`${BASE[payEnv(env)]}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json', prefer: 'return=representation', ...extraHeaders },
    body: body == null ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PayError(data?.details?.[0]?.issue || data?.name || 'paypal', res.status);
  return data;
}

export async function createOrder(env, tier, fetchFn = fetch) {
  if (!payEnabled(env)) throw new PayError('disabled', 503);
  if (!Object.hasOwn(TIERS, tier)) throw new PayError('bad_tier', 400);
  const data = await call(env, fetchFn, '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: tier, custom_id: tier,
      description: `coop-universe backer (${tier})`,
      amount: { currency_code: CURRENCY, value: TIERS[tier] },
    }],
    payment_source: { paypal: { experience_context: { brand_name: 'coop-universe', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' } } },
  }, { 'paypal-request-id': crypto.randomUUID() });
  return { id: data.id };
}

/** 결제 확정. 금액 · 통화 · 등급이 서버 기준과 맞을 때만 기록을 돌려준다. 개인 정보(이름 · 이메일)는 보관하지 않는다. */
export async function captureOrder(env, orderId, fetchFn = fetch) {
  if (!payEnabled(env)) throw new PayError('disabled', 503);
  if (typeof orderId !== 'string' || !ORDER_ID.test(orderId)) throw new PayError('bad_order', 400);
  const data = await call(env, fetchFn, `/v2/checkout/orders/${orderId}/capture`, null, { 'paypal-request-id': `cap-${orderId}` });
  const unit = data.purchase_units?.[0] || {};
  const cap = unit.payments?.captures?.[0];
  const tier = unit.custom_id || unit.reference_id;
  if (data.status !== 'COMPLETED' || !cap) throw new PayError('not_completed', 402);
  if (!Object.hasOwn(TIERS, tier) || cap.amount?.value !== TIERS[tier] || cap.amount?.currency_code !== CURRENCY) throw new PayError('amount_mismatch', 409);
  return {
    orderId: data.id, captureId: cap.id, tier, amount: cap.amount.value, currency: CURRENCY,
    status: cap.status, env: payEnv(env), country: data.payer?.address?.country_code || null, at: new Date().toISOString(),
  };
}

export async function saveRecord(env, rec) {
  if (env.STATE) await env.STATE.put(`pay:${rec.orderId}`, JSON.stringify(rec));
}
