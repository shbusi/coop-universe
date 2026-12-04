#!/usr/bin/env node
// 실측 미국 주 지도(SVG 경로) 생성: us-atlas(ISC, 원자료 미국 인구조사국 경계 · 공공 영역)의
// Albers USA 투영본(알래스카 · 하와이 삽입)을 주 코드별 SVG path 로 바꿔 site/game/us-map.js 에 쓴다.
// 사용: npm i us-atlas@3 topojson-client@3 (임시 폴더) → node tools/make_us_map.mjs <그 폴더>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { REGIONS } from '../site/game/regions.js';

const dir = path.resolve(process.argv[2] || '.');
const req = createRequire(path.join(dir, 'package.json'));
const topo = req('topojson-client');
const us = JSON.parse(fs.readFileSync(req.resolve('us-atlas/states-albers-10m.json'), 'utf8'));
const byName = new Map(REGIONS.us.areas.map((a) => [a.name, a.id]));
const r1 = (n) => Math.round(n * 10) / 10;

const ring = (pts) => {
  const out = [];
  let last = '';
  for (const [x, y] of pts) { const s = `${r1(x)},${r1(y)}`; if (s !== last) out.push(s); last = s; }
  return out.length > 2 ? `M${out.join('L')}Z` : '';
};
const areaC = (pts) => { // 넓이 · 무게중심
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f;
  }
  return { a: Math.abs(a / 2), x: cx / (3 * a), y: cy / (3 * a) };
};

const paths = {}, centers = {};
for (const f of topo.feature(us, us.objects.states).features) {
  const id = byName.get(f.properties.name);
  if (!id) continue; // 미국령 섬 등은 게임 지역이 아니다
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  paths[id] = polys.flatMap((p) => p.map(ring)).join('');
  const big = polys.map((p) => areaC(p[0])).sort((a, b) => b.a - a.a)[0];
  centers[id] = [r1(big.x), r1(big.y), Math.round(big.a)];
}
const missing = REGIONS.us.areas.map((a) => a.id).filter((id) => !paths[id]);
if (missing.length) throw new Error(`missing: ${missing}`);
const [w, h] = [975, 610]; // us-atlas Albers 출력 크기
const src = `// 생성 파일 — tools/make_us_map.mjs 로 다시 만든다. 손으로 고치지 말 것.
// 원자료: 미국 인구조사국 경계(공공 영역) · us-atlas (ISC, © Michael Bostock) Albers USA 투영, 알래스카 · 하와이 삽입.
export const VIEWBOX = '0 0 ${w} ${h}';
/** 주 코드 → SVG path d */
export const PATHS = ${JSON.stringify(paths)};
/** 주 코드 → [가장 큰 땅의 중심 x, y, 넓이] (라벨 위치 · 작은 주 판정) */
export const CENTERS = ${JSON.stringify(centers)};
`;
fs.writeFileSync('site/game/us-map.js', src);
console.log(`wrote site/game/us-map.js ${(src.length / 1024).toFixed(0)} KB, ${Object.keys(paths).length} states`);
