import { json } from '../../../lib/auth.js';

// 공개 게임 지도용 브이월드 키. 브이월드 지도 키는 등록 도메인에서만 동작하며 브라우저에서 쓰는 키다.
// 게임 전용 키(VWORLD_GAME_KEY)를 따로 발급해 넣는 것을 권장하고, 없으면 운영용 키를 쓴다.
export const onRequestGet = ({ env }) =>
  json({ vworldKey: env.VWORLD_GAME_KEY || env.VWORLD_KEY || null }, 200, { 'cache-control': 'public, max-age=300' });
