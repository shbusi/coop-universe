import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nwsWeather, kmaWeather, weatherFor } from '../lib/weather.js';
import { findArea } from '../site/game/regions.js';

const fx = (n) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');
const resp = (body, status = 200) => new Response(body, { status });

test('미국 국립기상청: 실제 응답(로드아일랜드)을 섭씨로 정규화, User-Agent 포함', async () => {
  const seen = [];
  const fetchFn = async (url, init) => { seen.push({ url, ua: init?.headers?.['user-agent'] }); return resp(url.includes('/points/') ? fx('nws-points-RI.json') : fx('nws-hourly-RI.json')); };
  const w = await nwsWeather(findArea('us', 'RI'), fetchFn);
  assert.equal(w.source, 'nws');
  assert.equal(w.tempC, 6.7); // 44°F
  assert.equal(w.summary, 'Mostly Cloudy');
  assert.equal(w.humidity, 89);
  assert.ok(seen.every((s) => s.ua && s.ua.includes('coop-universe')));
});

test('미국: 예보 주소가 api.weather.gov 가 아니면 거부', async () => {
  const fetchFn = async () => resp(JSON.stringify({ properties: { forecastHourly: 'https://evil.example/x' } }));
  await assert.rejects(nwsWeather(findArea('us', 'TX'), fetchFn), /nws_format/);
});

const kmaBody = (items, code = '00') => JSON.stringify({ response: { header: { resultCode: code }, body: { items: { item: items } } } });

test('기상청 초단기실황: 기온 · 습도 · 강수형태, 격자 · 기준시각 파라미터', async () => {
  let url;
  const fetchFn = async (u) => { url = new URL(u); return resp(kmaBody([{ category: 'T1H', obsrValue: '-3.4' }, { category: 'REH', obsrValue: '70' }, { category: 'PTY', obsrValue: '3' }])); };
  const w = await kmaWeather({ DATA_GO_KR_KEY: 'abc%2Bdef' }, findArea('kr', '11'), fetchFn, new Date('2026-12-04T05:50:00Z'));
  assert.deepEqual([w.tempC, w.humidity, w.pty], [-3.4, 70, 3]);
  assert.equal(url.searchParams.get('nx'), '60'); assert.equal(url.searchParams.get('ny'), '127');
  assert.equal(url.searchParams.get('base_time'), '1400');
  assert.equal(url.searchParams.get('serviceKey'), 'abc+def');
  assert.equal(w.at, '2026-12-04T14:00:00+09:00');
});

test('기상청: 키 없음 · 미등록 키 · 오류 코드', async () => {
  await assert.rejects(kmaWeather({}, findArea('kr', '11')), /no_key/);
  await assert.rejects(kmaWeather({ DATA_GO_KR_KEY: 'k' }, findArea('kr', '11'), async () => resp('<OpenAPI_ServiceResponse><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></OpenAPI_ServiceResponse>')), /kma_not_registered/);
  await assert.rejects(kmaWeather({ DATA_GO_KR_KEY: 'k' }, findArea('kr', '11'), async () => resp(kmaBody([], '03'))), /kma_03/);
});

test('지역별 출처 분기 · 캐시 · 잘못된 지역', async () => {
  const store = new Map();
  const STATE = { get: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null), put: async (k, v) => store.set(k, v) };
  let calls = 0;
  const fetchFn = async (u) => { calls++; return resp(String(u).includes('/points/') ? fx('nws-points-RI.json') : fx('nws-hourly-RI.json')); };
  const a = await weatherFor({ STATE }, 'us', 'RI', fetchFn);
  const b = await weatherFor({ STATE }, 'us', 'RI', fetchFn);
  assert.equal(a.source, 'nws'); assert.equal(b.cached, true); assert.equal(calls, 2);
  await assert.rejects(weatherFor({ STATE }, 'us', 'ZZ', fetchFn), /bad_area/);
  await assert.rejects(weatherFor({ STATE }, 'kr', '11', fetchFn), /no_key/);
});

test('네트워크 오류는 network 로', async () => {
  await assert.rejects(weatherFor({}, 'us', 'RI', async () => { throw new TypeError('fetch failed'); }), /network/);
});
