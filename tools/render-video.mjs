#!/usr/bin/env node
// 스튜디오 페이지를 녹화해 mp4 로 만든다. 숏폼 1080×1920 · 롱폼 1920×1080, 30fps, 무음 트랙 포함.
// 사용: node tools/render-video.mjs --base https://<사이트> --ep <id> --out out.mp4 [--lang en] [--view view.json] [--to YYYY-MM-DD]
//   --view: /api/twin 대신 이 JSON 을 쓴다 (로컬 테스트 · 같은 데이터로 여러 편 렌더)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ESM import 는 전역 설치를 못 찾으므로 require 로 읽는다 (CI 에서는 npm 으로 설치). 쓸 때만 읽는다.
const chromiumLazy = () => createRequire(import.meta.url)('playwright').chromium;

export async function renderVideo({ base, ep, out, lang = 'en', view = null, to = null, browser: shared = null }) {
  const browser = shared || await chromiumLazy().launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  try {
    // 크기를 알기 위해 먼저 계획만 읽는다
    const probe = await browser.newPage();
    if (view) await probe.route('**/api/twin', (r) => r.fulfill({ json: view }));
    const qs = new URLSearchParams({ ep, lang, render: '1', ...(to ? { to } : {}) });
    await probe.goto(`${base}/studio?${qs}`);
    await probe.waitForFunction(() => window.STUDIO?.ready, null, { timeout: 30000 });
    const info = await probe.evaluate(() => ({ id: STUDIO.id, fmt: STUDIO.fmt, duration: STUDIO.duration }));
    await probe.close();
    if (info.id !== ep) throw new Error(`episode not found: ${ep}`);
    const size = info.fmt === 'short' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };

    const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: tmp, size } });
    const t0 = Date.now();
    const page = await ctx.newPage();
    if (view) await page.route('**/api/twin', (r) => r.fulfill({ json: view }));
    await page.goto(`${base}/studio?${qs}`);
    await page.waitForFunction(() => window.STUDIO?.ready, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const start = (Date.now() - t0) / 1000;
    await page.evaluate(() => window.STUDIO.play());
    await page.waitForTimeout(400);
    const webm = await page.video().path();
    await ctx.close();

    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start.toFixed(2), '-i', webm,
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', String(info.duration),
      '-map', '0:v', '-map', '1:a', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
    return { ...info, out };
  } finally {
    if (!shared) await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => s.trim().split(/\s+/)));
  if (!a.base || !a.ep || !a.out) { console.error('usage: --base URL --ep ID --out FILE [--lang en] [--view view.json] [--to DATE]'); process.exit(2); }
  const view = a.view ? JSON.parse(fs.readFileSync(a.view, 'utf8')) : null;
  const r = await renderVideo({ base: a.base, ep: a.ep, out: a.out, lang: a.lang, view, to: a.to });
  console.log(JSON.stringify(r));
}
