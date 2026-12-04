// Cloudflare Worker 진입점: Pages Functions 핸들러와 미들웨어를 그대로 재사용하고,
// site/ 정적 파일은 빌드 때 생성되는 assets.gen.js 에 묶어서 서빙한다.
import { onRequest as middleware } from '../functions/_middleware.js';
import * as login from '../functions/api/login.js';
import * as logout from '../functions/api/logout.js';
import * as pub from '../functions/api/public.js';
import * as twin from '../functions/api/twin.js';
import * as weather from '../functions/api/weather.js';
import * as states from '../functions/api/states.js';
import * as community from '../functions/api/community.js';
import * as cVote from '../functions/api/community/vote.js';
import * as cName from '../functions/api/community/name.js';
import * as cGuess from '../functions/api/community/guess.js';
import * as opsCommunity from '../functions/api/ops/community.js';
import * as eventsApi from '../functions/api/events.js';
import * as opsEvents from '../functions/api/ops/events.js';
import * as importComments from '../functions/api/import/comments.js';
import * as mapConfig from '../functions/api/map/config.js';
import * as payConfig from '../functions/api/pay/config.js';
import * as payOrder from '../functions/api/pay/order.js';
import * as payCapture from '../functions/api/pay/capture.js';
import * as config from '../functions/api/ops/config.js';
import * as state from '../functions/api/ops/state.js';
import * as vworld from '../functions/api/ops/vworld.js';
import * as landtrade from '../functions/api/ops/landtrade.js';
import { ASSETS } from './assets.gen.js';

const ROUTES = {
  '/api/login': login,
  '/api/logout': logout,
  '/api/public': pub,
  '/api/twin': twin,
  '/api/weather': weather,
  '/api/states': states,
  '/api/community': community,
  '/api/community/vote': cVote,
  '/api/community/name': cName,
  '/api/community/guess': cGuess,
  '/api/ops/community': opsCommunity,
  '/api/events': eventsApi,
  '/api/ops/events': opsEvents,
  '/api/import/comments': importComments,
  '/api/map/config': mapConfig,
  '/api/pay/config': payConfig,
  '/api/pay/order': payOrder,
  '/api/pay/capture': payCapture,
  '/api/ops/config': config,
  '/api/ops/state': state,
  '/api/ops/vworld': vworld,
  '/api/ops/landtrade': landtrade,
};

const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', json: 'application/json',
};

function asset(url, method) {
  let p = url.pathname;
  if (p.endsWith('/')) p += 'index.html';
  let file = ASSETS[p] ?? ASSETS[p + '.html'] ?? ASSETS[p + '/index.html'];
  if (file === undefined) return null;
  if (ASSETS[p + '/index.html'] !== undefined && ASSETS[p] === undefined && ASSETS[p + '.html'] === undefined) {
    // /ops → /ops/ (상대 경로 모듈이 올바르게 로드되도록)
    return Response.redirect(new URL(p + '/', url).href, 308);
  }
  const name = ASSETS[p] !== undefined ? p : ASSETS[p + '.html'] !== undefined ? p + '.html' : p + '/index.html';
  const ext = name.split('.').pop();
  const headers = {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': ext === 'html' ? 'no-cache' : name.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache',
    'x-content-type-options': 'nosniff',
  };
  if (ext === 'html') {
    headers['referrer-policy'] = 'strict-origin-when-cross-origin';
    headers['x-frame-options'] = 'DENY';
  }
  return new Response(method === 'HEAD' ? null : file, { headers });
}

async function dispatch(request, env, ctx) {
  const url = new URL(request.url);
  const mod = ROUTES[url.pathname.replace(/\/$/, '')];
  if (mod) {
    const m = request.method.charAt(0) + request.method.slice(1).toLowerCase();
    const fn = mod['onRequest' + m] || mod.onRequest;
    if (!fn) return new Response('method not allowed', { status: 405 });
    return fn({ request, env, waitUntil: (p) => ctx.waitUntil(p), params: {} });
  }
  if (url.pathname.startsWith('/api/')) return new Response('not found', { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method not allowed', { status: 405 });
  if (url.pathname.endsWith('.html') && ASSETS[url.pathname] !== undefined) {
    const clean = url.pathname.replace(/(index)?\.html$/, '');
    return Response.redirect(new URL(clean || '/', url).href, 308);
  }
  return asset(url, request.method) || new Response('페이지를 찾을 수 없습니다', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export default {
  fetch(request, env, ctx) {
    return middleware({ request, env, next: () => dispatch(request, env, ctx) });
  },
};
