// 낮 길이 · 일출 일몰 (NOAA 일출 공식 근사, 대기 굴절 -0.833° 포함) 과 산란 영향 (게임 가정값)
const rad = Math.PI / 180, deg = 180 / Math.PI;
const toJulian = (d) => d.getTime() / 86400000 + 2440587.5;
const fromJulian = (j) => new Date((j - 2440587.5) * 86400000);

/** lat, lon(동경 +) 에서 date 가 속한 날의 일출 · 일몰 · 낮 길이(시간) */
export function daylight(lat, lon, date = new Date()) {
  const noon = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
  const n = Math.ceil(toJulian(noon) - 2451545.0 + 0.0008);
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad);
  const sinDec = Math.sin(lambda * rad) * Math.sin(23.4397 * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinDec) / (Math.cos(lat * rad) * cosDec);
  if (cosW <= -1) return { hours: 24, sunrise: null, sunset: null, polar: 'day' };
  if (cosW >= 1) return { hours: 0, sunrise: null, sunset: null, polar: 'night' };
  const w = Math.acos(cosW) * deg;
  return { hours: (2 * w) / 15, sunrise: fromJulian(jTransit - w / 360), sunset: fromJulian(jTransit + w / 360), polar: null };
}

/** 열두 달(15일 기준) 낮 길이 */
export const yearDaylight = (lat, lon, year = new Date().getUTCFullYear()) =>
  Array.from({ length: 12 }, (_, m) => daylight(lat, lon, new Date(Date.UTC(year, m, 15))).hours);

// ── 산란 영향 (게임 가정값: 방향은 실제와 같음 — 낮이 14시간 이상이면 최대, 짧아질수록 감소, 혹서 · 혹한에 감소)
export function layFactor(hours, tempC = null) {
  const light = 0.25 + 0.75 * Math.min(1, Math.max(0, (hours - 9) / 5));
  let temp = 1;
  if (tempC != null) {
    if (tempC > 27) temp = Math.max(0.6, 1 - (tempC - 27) * 0.05);
    else if (tempC < 0) temp = Math.max(0.7, 1 + tempC * 0.02);
  }
  return { light, temp, total: light * temp };
}

// ── 기상청 격자 변환 (람베르트 정각원추도법, 기상청 동네예보 격자 5km)
export function kmaGrid(lat, lon) {
  const RE = 6371.00877 / 5.0, SLAT1 = 30 * rad, SLAT2 = 60 * rad, OLON = 126 * rad, OLAT = 38 * rad, XO = 43, YO = 136;
  let sn = Math.tan(Math.PI * 0.25 + SLAT2 * 0.5) / Math.tan(Math.PI * 0.25 + SLAT1 * 0.5);
  sn = Math.log(Math.cos(SLAT1) / Math.cos(SLAT2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + SLAT1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(SLAT1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + OLAT * 0.5);
  ro = (RE * sf) / Math.pow(ro, sn);
  let ra = Math.tan(Math.PI * 0.25 + lat * rad * 0.5);
  ra = (RE * sf) / Math.pow(ra, sn);
  let theta = lon * rad - OLON;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;
  return { nx: Math.floor(ra * Math.sin(theta) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5) };
}
