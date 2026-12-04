// YouTube Data API v3 최소 클라이언트: 토큰 갱신 · 올린 에피소드 목록 · 이어 올리기(resumable) 업로드.
// 비밀값은 환경 변수로만 받는다 (GitHub Secrets). 로그에 토큰을 찍지 않는다.
import fs from 'node:fs';

const API = 'https://www.googleapis.com/youtube/v3';
export class YtError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function ok(res, what) {
  if (res.ok) return res;
  let reason = '';
  try { const j = await res.json(); reason = j.error?.errors?.[0]?.reason || j.error?.message || j.error || ''; } catch {}
  throw new YtError(`${what}: HTTP ${res.status} ${reason}`.trim(), res.status);
}

export async function accessToken({ clientId, clientSecret, refreshToken }, fetchFn = fetch) {
  const res = await ok(await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }),
  }), 'token');
  return (await res.json()).access_token;
}

/** 채널에 이미 올린 에피소드 id (설명 끝의 ep:<id> 줄). 최근 pages×50 개만 본다 — 할당량 1단위/쪽 */
export async function uploadedEpisodes(token, { epIdFrom, pages = 2 }, fetchFn = fetch) {
  const auth = { authorization: `Bearer ${token}` };
  const ch = await (await ok(await fetchFn(`${API}/channels?part=contentDetails&mine=true`, { headers: auth }), 'channels')).json();
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new YtError('no channel for this account');
  const ids = new Map(); // ep id → videoId (Set 처럼 .has 로도 쓴다)
  let pageToken = '';
  for (let i = 0; i < pages; i++) {
    const u = `${API}/playlistItems?part=snippet&maxResults=50&playlistId=${uploads}${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const j = await (await ok(await fetchFn(u, { headers: auth }), 'playlistItems')).json();
    for (const it of j.items || []) { const id = epIdFrom(it.snippet?.description); if (id && !ids.has(id)) ids.set(id, it.snippet?.resourceId?.videoId); }
    if (!(pageToken = j.nextPageToken)) break;
  }
  return ids;
}

/** 업로드 (할당량 약 1600단위). privacyStatus 기본 private — 감사 안 받은 API 프로젝트는 어차피 비공개로 고정된다 */
export async function uploadVideo(token, file, meta, { privacyStatus = 'private', madeForKids }, fetchFn = fetch) {
  if (typeof madeForKids !== 'boolean') throw new YtError('madeForKids must be decided explicitly (true/false)');
  const size = fs.statSync(file).size;
  const body = {
    snippet: { title: meta.title, description: meta.description, tags: meta.tags, categoryId: meta.categoryId,
      defaultLanguage: meta.defaultLanguage, defaultAudioLanguage: meta.defaultAudioLanguage },
    status: { privacyStatus, selfDeclaredMadeForKids: madeForKids, embeddable: true, license: 'youtube' },
  };
  const init = await ok(await fetchFn('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(size) },
    body: JSON.stringify(body),
  }), 'upload init');
  const where = init.headers.get('location');
  if (!where) throw new YtError('upload init: no session URL');
  const put = await ok(await fetchFn(where, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size) }, body: fs.readFileSync(file) }), 'upload');
  return (await put.json()).id;
}

/** 영상 하나의 최상위 댓글 (최근 maxPages×100개). 할당량 1단위/쪽. 작성자는 채널 id 로만 넘긴다 */
export async function videoComments(token, videoId, { maxPages = 3 } = {}, fetchFn = fetch) {
  const out = [];
  let pageToken = '';
  for (let i = 0; i < maxPages; i++) {
    const u = `${API}/commentThreads?part=snippet&maxResults=100&textFormat=plainText&videoId=${videoId}${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const res = await fetchFn(u, { headers: { authorization: `Bearer ${token}` } });
    if (res.status === 403) break; // 댓글이 꺼진 영상 (아동용 등)
    const j = await (await ok(res, 'commentThreads')).json();
    for (const it of j.items || []) {
      const c = it.snippet?.topLevelComment?.snippet;
      if (c?.authorChannelId?.value) out.push({ author: c.authorChannelId.value, text: c.textOriginal || c.textDisplay || '' });
    }
    if (!(pageToken = j.nextPageToken)) break;
  }
  return out;
}

/** 에피소드 id → 댓글이 무엇에 대한 것인지: ask-<투표> = 투표, count-/candle-<배치> = 부화 예상 */
export function commentTarget(ep) {
  let m;
  if ((m = ep.match(/^ask-([a-z0-9-]{3,24})$/))) return { poll: m[1] };
  if ((m = ep.match(/^(?:count|candle)-([0-9a-f]{16})/))) return { batch: m[1] };
  return null;
}
