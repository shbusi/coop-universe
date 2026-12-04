import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daylight, yearDaylight, layFactor, kmaGrid } from '../site/game/sky.js';
import { REGIONS, findArea } from '../site/game/regions.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('낮 길이: 춘분 무렵 적도 · 중위도 ≈ 12시간대', () => {
  near(daylight(0, 0, new Date(Date.UTC(2026, 2, 20))).hours, 12.1, 0.15, '적도');
  near(daylight(37.57, 126.98, new Date(Date.UTC(2026, 2, 20))).hours, 12.1, 0.3, '서울 춘분');
});

test('낮 길이: 서울 하지 ≈ 14.6h, 동지 ≈ 9.6h', () => {
  near(daylight(37.57, 126.98, new Date(Date.UTC(2026, 5, 21))).hours, 14.6, 0.25, '하지');
  near(daylight(37.57, 126.98, new Date(Date.UTC(2026, 11, 21))).hours, 9.6, 0.25, '동지');
});

test('극지: 백야 · 극야', () => {
  assert.equal(daylight(78, 15, new Date(Date.UTC(2026, 5, 21))).polar, 'day');
  assert.equal(daylight(78, 15, new Date(Date.UTC(2026, 11, 21))).polar, 'night');
});

test('일출이 일몰보다 앞서고, 서울 일출은 한국 아침', () => {
  const d = daylight(37.57, 126.98, new Date(Date.UTC(2026, 5, 21)));
  assert.ok(d.sunrise < d.sunset);
  const kstHour = (d.sunrise.getUTCHours() + 9) % 24;
  assert.ok(kstHour === 5, `KST ${kstHour}`);
});

test('열두 달 곡선: 북반구는 6월이 가장 길다', () => {
  const y = yearDaylight(41.83, -71.41);
  assert.equal(y.indexOf(Math.max(...y)), 5);
  assert.equal(y.indexOf(Math.min(...y)), 11);
});

test('산란 영향: 낮이 길수록, 온화할수록 높다', () => {
  assert.equal(layFactor(15).total, 1);
  assert.ok(layFactor(10).total < layFactor(13).total);
  assert.ok(layFactor(15, 35).total < layFactor(15, 20).total);
  assert.ok(layFactor(15, -15).total < layFactor(15, 5).total);
});

test('기상청 격자: 서울시청 (60,127), 부산시청 연제구 (98,76)', () => {
  assert.deepEqual(kmaGrid(37.5665, 126.978), { nx: 60, ny: 127 });
  assert.deepEqual(kmaGrid(35.1798, 129.0750), { nx: 98, ny: 76 });
});

test('지역 데이터: 미국 51곳(50주+DC), 한국 17곳, 좌표 범위', () => {
  assert.equal(REGIONS.us.areas.length, 51);
  assert.equal(REGIONS.kr.areas.length, 17);
  for (const [r, reg] of Object.entries(REGIONS)) {
    const ids = new Set(reg.areas.map((a) => a.id));
    assert.equal(ids.size, reg.areas.length, `${r} 중복`);
    for (const a of reg.areas) {
      if (r === 'kr') { assert.ok(a.lat > 33 && a.lat < 38.7 && a.lon > 124.5 && a.lon < 131, a.name); }
      else { assert.ok(a.lat > 18 && a.lat < 72 && a.lon > -170 && a.lon < -66, a.name); }
      assert.ok(a.tz);
    }
  }
  assert.equal(findArea('us', 'RI').breed, 'Rhode Island Red');
  assert.equal(findArea('us', 'XX'), null);
});
