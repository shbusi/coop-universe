import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrder, captureOrder, publicConfig, TIERS } from '../lib/paypal.js';
import { onRequestPost as orderPost } from '../functions/api/pay/order.js';

const ENV = { PAYPAL_CLIENT_ID: 'cid', PAYPAL_CLIENT_SECRET: 'sec' };

function fakePayPal(captureBody) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tok' }));
    if (url.endsWith('/v2/checkout/orders')) return new Response(JSON.stringify({ id: 'ORDER1234567', status: 'CREATED' }), { status: 201 });
    if (url.includes('/capture')) return new Response(JSON.stringify(captureBody));
    return new Response('{}', { status: 404 });
  };
  return { fn, calls };
}
const captured = (tier, value, currency = 'USD') => ({
  id: 'ORDER1234567', status: 'COMPLETED', payer: { email_address: 'x@example.com', name: { given_name: 'X' }, address: { country_code: 'US' } },
  purchase_units: [{ custom_id: tier, payments: { captures: [{ id: 'CAP1', status: 'COMPLETED', amount: { value, currency_code: currency } }] } }],
});

test('설정: 비밀값이 없으면 꺼짐, 클라이언트 ID 비노출', () => {
  assert.equal(publicConfig({}).enabled, false);
  assert.equal(publicConfig({}).clientId, null);
  assert.equal(publicConfig(ENV).env, 'sandbox');
  assert.equal(publicConfig({ ...ENV, PAYPAL_ENV: 'live' }).env, 'live');
  assert.ok(!JSON.stringify(publicConfig(ENV)).includes('sec'));
});

test('주문 생성: 금액은 서버 등급표에서만, sandbox 주소 사용', async () => {
  const { fn, calls } = fakePayPal();
  const r = await createOrder(ENV, 'coop', fn);
  assert.equal(r.id, 'ORDER1234567');
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.purchase_units[0].amount.value, TIERS.coop);
  assert.ok(calls[1].url.startsWith('https://api-m.sandbox.paypal.com'));
  await assert.rejects(createOrder(ENV, 'free', fn), /bad_tier/);
  await assert.rejects(createOrder({}, 'coop', fn), /disabled/);
});

test('결제 확정: 금액 · 통화가 맞을 때만, 개인 정보는 저장 안 함', async () => {
  const ok = await captureOrder(ENV, 'ORDER1234567', fakePayPal(captured('founder', '40.00')).fn);
  assert.equal(ok.tier, 'founder');
  assert.equal(ok.country, 'US');
  assert.ok(!JSON.stringify(ok).includes('example.com'));
  await assert.rejects(captureOrder(ENV, 'ORDER1234567', fakePayPal(captured('founder', '1.00')).fn), /amount_mismatch/);
  await assert.rejects(captureOrder(ENV, 'ORDER1234567', fakePayPal(captured('founder', '40.00', 'EUR')).fn), /amount_mismatch/);
  await assert.rejects(captureOrder(ENV, '../evil', fakePayPal().fn), /bad_order/);
  await assert.rejects(captureOrder(ENV, 'ORDER1234567', fakePayPal({ status: 'PAYER_ACTION_REQUIRED', purchase_units: [] }).fn), /not_completed/);
});

test('다른 출처의 요청은 거부', async () => {
  const req = new Request('https://coop.example/api/pay/order', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{"tier":"seed"}' });
  const res = await orderPost({ request: req, env: ENV });
  assert.equal(res.status, 403);
});
