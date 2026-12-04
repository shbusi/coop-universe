import { json } from '../../../lib/auth.js';
import { captureOrder, saveRecord, PayError } from '../../../lib/paypal.js';
import { readSmall } from './order.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await readSmall(request);
    const rec = await captureOrder(env, body.id);
    await saveRecord(env, rec);
    return json({ ok: true, id: rec.orderId, tier: rec.tier }, 200, { 'cache-control': 'no-store' });
  } catch (e) {
    return json({ error: e instanceof PayError ? e.code : 'server' }, e.status || 500);
  }
}
