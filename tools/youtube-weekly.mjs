#!/usr/bin/env node
// 매주: 트윈 데이터 → 이번 주 에피소드(롱폼 1 + 숏폼 여러 개) → 렌더 → (설정돼 있으면) 유튜브 업로드.
// 환경 변수
//   SITE_URL            사이트 주소 (필수)
//   YT_CLIENT_ID · YT_CLIENT_SECRET · YT_REFRESH_TOKEN   — 셋 다 있어야 업로드. 없으면 렌더만 (dry run)
//   YT_MADE_FOR_KIDS    true | false — 업로드하려면 반드시 정해야 한다 (아동용 여부는 채널 주인이 판단)
//   YT_PRIVACY          private(기본) | unlisted | public
//   YT_MAX_UPLOADS      한 번에 올릴 최대 편수 (기본 4: 하루 할당량 10,000 ÷ 업로드 1,600)
//   VIDEO_LANG          en(기본) · es · zh · tl · vi · ko
//   OUT_DIR             결과 폴더 (기본 out/videos)
//   IMPORT_TOKEN        있으면 질문 영상(투표 · 부화 예상)의 댓글 "#OH B" · "#OH 9" 을 사이트 집계에 넣는다
// 인자: --view file.json (사이트 대신 이 데이터) · --dry-run · --comments-only (댓글만 가져오고 끝)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { episodes, videoMeta, epIdFrom } from '../site/game/story.js';
import { weekIndex } from '../site/game/states.js';
import { renderVideo } from './render-video.mjs';
import { accessToken, uploadedEpisodes, uploadVideo, videoComments, commentTarget } from './youtube.mjs';

const env = process.env;
const args = process.argv.slice(2);
const viewArg = args.includes('--view') ? args[args.indexOf('--view') + 1] : null;
const dry = args.includes('--dry-run');
const site = (env.SITE_URL || '').replace(/\/$/, '');
if (!site) { console.error('SITE_URL is required'); process.exit(2); }
const lang = env.VIDEO_LANG || 'en';
const outDir = env.OUT_DIR || 'out/videos';
const max = Number(env.YT_MAX_UPLOADS || 4);
const creds = { clientId: env.YT_CLIENT_ID, clientSecret: env.YT_CLIENT_SECRET, refreshToken: env.YT_REFRESH_TOKEN };
const canUpload = !dry && creds.clientId && creds.clientSecret && creds.refreshToken;
let madeForKids;
if (canUpload) {
  if (!['true', 'false'].includes(env.YT_MADE_FOR_KIDS)) { console.error('YT_MADE_FOR_KIDS must be set to true or false before uploading'); process.exit(2); }
  madeForKids = env.YT_MADE_FOR_KIDS === 'true';
}

const commentsOnly = args.includes('--comments-only');

// 질문 영상의 댓글을 사이트 집계로 (작성자 채널 id 는 사이트에서 해시로만 중복 확인)
async function importAllComments(token, done) {
  if (!env.IMPORT_TOKEN) { console.log('IMPORT_TOKEN not set: skipping comment import'); return; }
  for (const [ep, videoId] of done) {
    const target = commentTarget(ep);
    if (!target || !videoId) continue;
    const items = await videoComments(token, videoId);
    if (!items.length) continue;
    const r = await fetch(`${site}/api/import/comments`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.IMPORT_TOKEN}` },
      body: JSON.stringify({ ...target, items }) });
    console.log(`comments ${ep}: ${items.length} read, ${r.ok ? (await r.json()).added : `error ${r.status}`} counted`);
  }
}
if (commentsOnly) {
  if (!creds.clientId || !creds.clientSecret || !creds.refreshToken) { console.log('YouTube secrets not set: nothing to do'); process.exit(0); }
  const token = await accessToken(creds);
  await importAllComments(token, await uploadedEpisodes(token, { epIdFrom, pages: 2 }));
  process.exit(0);
}

const view = viewArg ? JSON.parse(fs.readFileSync(viewArg, 'utf8')) : await (await fetch(`${site}/api/twin`)).json();
// 주 대항 데이터도 같이 고정해서 넘긴다 (스튜디오가 view.states 를 쓴다)
if (!view.states) view.states = await fetch(`${site}/api/states`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const dict = (await import(`../site/i18n/${lang}.js`)).default;
const en = (await import('../site/i18n/en.js')).default;
// 영상을 만들기 전에 댓글부터 반영한다 (결과 영상에 댓글 표도 들어가도록)
let token = null, done = new Map();
if (canUpload) {
  token = await accessToken(creds);
  done = await uploadedEpisodes(token, { epIdFrom, pages: 4 });
  await importAllComments(token, done);
}
if (!view.community) view.community = await fetch(`${site}/api/community`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (!view.seasonEvents) view.seasonEvents = await fetch(`${site}/api/events`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const eps = episodes(view, { states: view.states, community: view.community, events: view.seasonEvents });
let plans = [...(eps.long ? [eps.long] : []), ...eps.shorts];
console.log(`week ${eps.from}..${eps.to}: ${plans.length} episode(s) planned`);

// "50개 주" 시리즈는 매주 한 편: 아직 안 올린 것 중 맨 앞 (업로드 정보가 없으면 주차로 고른다)
if (canUpload) {
  plans = plans.filter((p) => !done.has(p.id));
  console.log(`${plans.length} not yet on the channel`);
}
const nextState = canUpload ? eps.series.find((p) => !done.has(p.id)) : eps.series[weekIndex(eps.to) % eps.series.length];
plans = plans.slice(0, max - (nextState ? 1 : 0));
if (nextState) plans.push(nextState);

fs.mkdirSync(outDir, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const report = [];
try {
  for (const p of plans) {
    const file = path.join(outDir, `${p.id}.mp4`);
    // 렌더는 사이트의 /studio 를 쓰되, 데이터는 방금 읽은 것으로 고정한다 (주중에 바뀌어도 메타와 영상이 같게)
    await renderVideo({ base: site, ep: p.id, out: file, lang, view, browser });
    const meta = videoMeta(p, dict, { site, lang, fallback: en });
    fs.writeFileSync(file.replace(/\.mp4$/, '.json'), JSON.stringify(meta, null, 2));
    let videoId = null;
    if (canUpload) videoId = await uploadVideo(token, file, meta, { privacyStatus: env.YT_PRIVACY || 'private', madeForKids });
    report.push({ id: p.id, fmt: p.fmt, seconds: p.duration, title: meta.title, videoId });
    console.log(`${p.fmt.padEnd(5)} ${p.id} → ${videoId ? `https://youtu.be/${videoId}` : file}`);
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ from: eps.from, to: eps.to, uploaded: !!canUpload, items: report }, null, 2));
if (!canUpload) console.log('dry run: videos rendered, nothing uploaded (YouTube secrets not set)');
