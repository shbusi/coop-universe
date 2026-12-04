// 지역별 날씨: 미국 = 미국 국립기상청(api.weather.gov, 키 없음), 한국 = 기상청 초단기실황(공공데이터포털, DATA_GO_KR_KEY)
import { findArea, REGIONS } from '../site/game/regions.js';
import { kmaGrid } from '../site/game/sky.js';

const UA = 'coop-universe (https://github.com/shbusi/coop-universe)';
const TTL = 1800;
export class WxError extends Error { constructor(code, status = 502) { super(code); this.code = code; this.status = status; } }
const r1 = (x) => Math.round(x * 10) / 10;

export async function nwsWeather(area, fetchFn = fetch) {
  const headers = { 'user-agent': UA, accept: 'application/geo+json' };
  const p = await fetchFn(`https://api.weather.gov/points/${area.lat.toFixed(4)},${area.lon.toFixed(4)}`, { headers });
  if (!p.ok) throw new WxError('nws_points', p.status === 404 ? 404 : 502);
  const url = (await p.json())?.properties?.forecastHourly;
  if (typeof url !== 'string' || !url.startsWith('https://api.weather.gov/')) throw new WxError('nws_format');
  const f = await fetchFn(url, { headers });
  if (!f.ok) throw new WxError('nws_forecast');
  const per = (await f.json())?.properties?.periods?.[0];
  if (!per || typeof per.temperature !== 'number') throw new WxError('nws_format');
  const tempC = per.temperatureUnit === 'F' ? ((per.temperature - 32) * 5) / 9 : per.temperature;
  return {
    source: 'nws', tempC: r1(tempC), summary: String(per.shortForecast || '').slice(0, 80),
    humidity: per.relativeHumidity?.value ?? null, precipChance: per.probabilityOfPrecipitation?.value ?? null, at: per.startTime,
  };
}

/** 초단기실황 발표 기준 시각 (매시 정시 자료, 40분 이후 제공) */
export function kmaBase(now = new Date()) {
  let k = new Date(now.getTime() + 9 * 3600e3);
  if (k.getUTCMinutes() < 40) k = new Date(k.getTime() - 3600e3);
  return { base_date: k.toISOString().slice(0, 10).replace(/-/g, ''), base_time: `${String(k.getUTCHours()).padStart(2, '0')}00` };
}
const serviceKey = (k) => { try { return k.includes('%') ? decodeURIComponent(k) : k; } catch { return k; } };

export async function kmaWeather(env, area, fetchFn = fetch, now = new Date()) {
  if (!env.DATA_GO_KR_KEY) throw new WxError('no_key', 503);
  const { nx, ny } = kmaGrid(area.lat, area.lon);
  const { base_date, base_time } = kmaBase(now);
  const u = new URL('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst');
  for (const [k, v] of Object.entries({ serviceKey: serviceKey(env.DATA_GO_KR_KEY.trim()), pageNo: 1, numOfRows: 20, dataType: 'JSON', base_date, base_time, nx, ny }))
    u.searchParams.set(k, String(v));
  const res = await fetchFn(u.href);
  const text = await res.text();
  if (/SERVICE_KEY_IS_NOT_REGISTERED|SERVICE ACCESS DENIED/.test(text)) throw new WxError('kma_not_registered', 503);
  let j; try { j = JSON.parse(text); } catch { throw new WxError('kma_format'); }
  const code = j?.response?.header?.resultCode;
  if (code !== '00') throw new WxError(`kma_${code || 'error'}`);
  const items = Object.fromEntries((j.response.body?.items?.item || []).map((it) => [it.category, Number(it.obsrValue)]));
  if (!Number.isFinite(items.T1H)) throw new WxError('kma_format');
  return {
    source: 'kma', tempC: r1(items.T1H), summary: null, pty: Number.isFinite(items.PTY) ? items.PTY : 0,
    humidity: Number.isFinite(items.REH) ? items.REH : null, precipChance: null,
    at: `${base_date.slice(0, 4)}-${base_date.slice(4, 6)}-${base_date.slice(6)}T${base_time.slice(0, 2)}:00:00+09:00`,
  };
}

export async function weatherFor(env, region, areaId, fetchFn = fetch) {
  const area = findArea(region, areaId);
  if (!area) throw new WxError('bad_area', 400);
  const key = `wx:${region}:${area.id}`;
  const cached = env.STATE ? await env.STATE.get(key, 'json') : null;
  if (cached) return { ...cached, cached: true };
  let wx;
  try {
    wx = REGIONS[region].weather === 'nws' ? await nwsWeather(area, fetchFn) : await kmaWeather(env, area, fetchFn);
  } catch (e) {
    throw e instanceof WxError ? e : new WxError('network', 502);
  }
  if (env.STATE) await env.STATE.put(key, JSON.stringify(wx), { expirationTtl: TTL });
  return wx;
}
