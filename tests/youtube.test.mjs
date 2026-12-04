import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { accessToken, uploadedEpisodes, uploadVideo, videoComments, commentTarget, YtError } from '../tools/youtube.mjs';
import { epIdFrom } from '../site/game/story.js';

const json = (o, init = {}) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json', ...(init.headers || {}) }, ...init });

test('토큰 갱신은 refresh_token 그랜트로', async () => {
  let body;
  const tok = await accessToken({ clientId: 'c', clientSecret: 's', refreshToken: 'r' }, async (u, o) => { body = o.body.toString(); return json({ access_token: 'AT' }); });
  assert.equal(tok, 'AT');
  assert.match(body, /grant_type=refresh_token/);
});

test('이미 올린 에피소드를 설명의 ep: 줄로 찾는다', async () => {
  const f = async (u) => u.includes('/channels') ? json({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] })
    : json({ items: [{ snippet: { description: 'hi\n\nep:hatch-abc', resourceId: { videoId: 'V1' } } }, { snippet: { description: 'no tag' } }] });
  assert.deepEqual([...await uploadedEpisodes('AT', { epIdFrom }, f)], [['hatch-abc', 'V1']]);
});

test('업로드: 아동용 여부를 정하지 않으면 거부 · 정하면 resumable 두 단계', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yt-')), 'v.mp4');
  fs.writeFileSync(file, Buffer.alloc(10));
  const meta = { title: 't', description: 'd', tags: [], categoryId: '15', defaultLanguage: 'en', defaultAudioLanguage: 'zxx' };
  await assert.rejects(uploadVideo('AT', file, meta, {}, async () => json({})), YtError);
  const calls = [];
  const f = async (u, o) => {
    calls.push([u, o]);
    return calls.length === 1 ? new Response(null, { status: 200, headers: { location: 'https://upload.example/session' } }) : json({ id: 'VID' });
  };
  assert.equal(await uploadVideo('AT', file, meta, { madeForKids: false }, f), 'VID');
  const sent = JSON.parse(calls[0][1].body);
  assert.equal(sent.status.privacyStatus, 'private');
  assert.equal(sent.status.selfDeclaredMadeForKids, false);
  assert.equal(calls[1][0], 'https://upload.example/session');
  assert.equal(calls[1][1].headers['content-length'], '10');
});

test('API 오류는 이유와 함께', async () => {
  await assert.rejects(accessToken({}, async () => json({ error: 'invalid_grant' }, { status: 400 })), /invalid_grant/);
});

test('댓글: 질문 영상만 대상 · 작성자 채널 id 와 본문만', async () => {
  assert.deepEqual(commentTarget('ask-pick-2'), { poll: 'pick-2' });
  assert.deepEqual(commentTarget('count-0123456789abcdef-2026-12-06'), { batch: '0123456789abcdef' });
  assert.deepEqual(commentTarget('candle-0123456789abcdef'), { batch: '0123456789abcdef' });
  assert.equal(commentTarget('hatch-0123456789abcdef'), null);
  const f = async () => json({ items: [{ snippet: { topLevelComment: { snippet: { authorChannelId: { value: 'UC1' }, authorDisplayName: 'Someone', textOriginal: '#OH B' } } } }] });
  assert.deepEqual(await videoComments('AT', 'V1', {}, f), [{ author: 'UC1', text: '#OH B' }]);
  assert.deepEqual(await videoComments('AT', 'V1', {}, async () => new Response('{}', { status: 403 })), []);
});
