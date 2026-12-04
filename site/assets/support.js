import { h, spr } from './common.js';
import { boot } from './header.js';
import { t, raw, currentLang } from './i18n.js';

await boot('support');
const $ = (id) => document.getElementById(id);
const status = (msg, cls = '') => { $('pay-status').className = cls; $('pay-status').textContent = msg; };
const LOCALE = { en: 'en-US', es: 'es-US', zh: 'zh-CN', tl: 'fil-PH', vi: 'vi-VN', ko: 'ko-KR' };
const ICON = { seed: 'sprout', coop: 'coop', founder: 'hen' };

let cfg;
try { cfg = await (await fetch('/api/pay/config')).json(); } catch { cfg = { enabled: false, tiers: {} }; }
const money = (v) => new Intl.NumberFormat(LOCALE[currentLang()], { style: 'currency', currency: cfg.currency || 'USD' }).format(Number(v));
const tierText = (k) => raw(`support.tiers.${k}`) || [k, ''];

let tier = 'coop';
function renderTiers() {
  $('tiers').replaceChildren(...Object.entries(cfg.tiers || {}).map(([k, v]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(k === tier), class: `card tier${k === tier ? ' on' : ''}`,
    onclick: () => { tier = k; renderTiers(); showSelected(); },
  }, spr(ICON[k] || 'egg'), h('b', {}, tierText(k)[0]), h('span', { class: 'amount' }, money(v)), h('span', { class: 'muted' }, tierText(k)[1]))));
}
const showSelected = () => status(t('support.selected', { name: tierText(tier)[0], amount: money(cfg.tiers[tier]) }));

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.status);
  return data;
}

function loadSdk(clientId) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${cfg.currency}&intent=capture&components=buttons`;
    s.onload = resolve; s.onerror = () => reject(new Error('sdk'));
    document.head.append(s);
  });
}

renderTiers();
if (!cfg.enabled) {
  status(t('support.notReady'), 'muted');
} else {
  showSelected();
  if (cfg.env !== 'live') $('paypal').before(h('p', { class: 'chip sandbox' }, t('support.sandbox')));
  try {
    await loadSdk(cfg.clientId);
    window.paypal.Buttons({
      style: { layout: 'vertical', shape: 'rect', label: 'pay' },
      createOrder: async () => (await post('/api/pay/order', { tier })).id,
      onApprove: async (data) => {
        const r = await post('/api/pay/capture', { id: data.orderID });
        status(t('support.thanks', { id: r.id }), 'ok');
        $('paypal').replaceChildren();
      },
      onCancel: () => status(t('support.cancel'), 'muted'),
      onError: (err) => status(t('support.error', { msg: err?.message || 'error' }), 'err'),
    }).render('#paypal');
  } catch (e) {
    status(t('support.error', { msg: e.message }), 'err');
  }
}
