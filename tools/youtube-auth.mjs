#!/usr/bin/env node
// 한 번만, 채널 주인이 자기 컴퓨터에서 실행: 유튜브 업로드용 refresh token 을 받는다.
//   YT_CLIENT_ID=... YT_CLIENT_SECRET=... node tools/youtube-auth.mjs
// 브라우저에서 채널 계정으로 승인하면 터미널에 refresh token 이 나온다.
// 그 값은 GitHub → Settings → Secrets → Actions 의 YT_REFRESH_TOKEN 에만 넣는다 (채팅 · 커밋 금지).
import http from 'node:http';
import crypto from 'node:crypto';

const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) { console.error('Set YT_CLIENT_ID and YT_CLIENT_SECRET (OAuth client of type "Desktop app").'); process.exit(2); }
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const state = crypto.randomBytes(16).toString('hex');
const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname !== '/cb') { res.writeHead(404).end(); return; }
  if (u.searchParams.get('state') !== state || !u.searchParams.get('code')) { res.writeHead(400).end('bad request'); return; }
  const redirect = `http://127.0.0.1:${server.address().port}/cb`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: u.searchParams.get('code'), client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }) });
  const j = await r.json();
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(j.refresh_token ? 'Done. Return to the terminal.' : 'Failed. See the terminal.');
  if (j.refresh_token) console.log(`\nYT_REFRESH_TOKEN (put this in GitHub Secrets only):\n${j.refresh_token}\n`);
  else console.error('No refresh token:', j.error || r.status, '(remove the app at myaccount.google.com/permissions and try again)');
  server.close();
});
server.listen(0, '127.0.0.1', () => {
  const redirect = `http://127.0.0.1:${server.address().port}/cb`;
  const q = new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256' });
  console.log(`Open this URL and sign in with the channel's Google account:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?${q}\n`);
});
