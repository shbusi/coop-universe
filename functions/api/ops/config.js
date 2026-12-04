import { json } from '../../../lib/auth.js';

// 로그인한 운영자 브라우저에만 알려 주는 연동 설정.
// 브이월드 키는 브라우저 지도용(등록 도메인에서만 동작)이라 운영 화면에 전달한다. 공공데이터포털 키는 서버에만 둔다.
export const onRequestGet = ({ env }) => json({
  vworldKey: env.VWORLD_KEY || null,
  vworldDomain: env.VWORLD_DOMAIN || null,
  dataGoKr: !!env.DATA_GO_KR_KEY,
});
