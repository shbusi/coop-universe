# coop-universe

양계(품종닭·부화) · 농사 · 유튜브 · 게임을 하나의 세계관으로 묶는 프로젝트의 **청사진 공개 페이지**와 **운영 관리·평가 화면**입니다.

| 경로 | 누가 보나 | 내용 |
| --- | --- | --- |
| `/` | 모두 | 청사진, 로드맵, 공개로 표시한 운영 일지·부화 기록 |
| `/ops` | 운영자만 (비밀번호) | 요약, 부지 선정, 로드맵 관리, 운영 일지, 부화 배치, 월간 평가 |

운영 화면에서 항목마다 **공개** 체크를 켜면 공개 페이지에 나타납니다. 월간 평가는 공개되지 않습니다.

## 부지 선정 (운영 화면)

후보지마다 **필수 조건**(가축사육제한구역 아님, 맹지 아님, 축사·창고 건축 가능, 보호구역 규제 없음, 전기 인입 가능)을
미확인 → 통과 → 불가로 표시하고, 8개 기준을 하트 1~5개로 평가합니다. 총점은 기준별 가중치(0~5)를 곱한 백분율이며,
필수 조건에 불가가 하나라도 있으면 점수와 관계없이 순위 뒤로 갑니다. 부지 정보는 공개 페이지에 나가지 않습니다.

위성지도: 후보지 좌표는 지도 클릭, 핀 끌기, 또는 `위도, 경도` 붙여넣기로 저장합니다. 핀을 누르면 200m·500m·1km 반경을,
`거리 재기`로 민가·도로까지 거리를 확인할 수 있고, 카카오맵·로드뷰·구글 위성 바로가기를 제공합니다.
지도는 [Leaflet](https://leafletjs.com)(BSD-2, `site/assets/vendor/leaflet/`)과 Esri World Imagery 위성 타일,
OpenStreetMap 타일을 씁니다. 지적도(필지 경계)가 필요하면 브이월드 API 키를 받아 레이어를 추가할 수 있습니다.

## 디자인

도트아트 테마입니다. 스프라이트는 `tools/make_sprites.py` 의 문자 그리드로 정의하고 SVG 로 생성합니다
(`python3 tools/make_sprites.py` → `site/assets/px/`). 글꼴은 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를
`site/assets/fonts/` 에 함께 배포합니다. 라이트/다크(밤 농장) 테마는 기기 설정을 따릅니다.

## 구조

```
site/        정적 페이지 (공개 페이지, 로그인, 운영 화면)
functions/   Cloudflare Pages Functions — 접근 제어 미들웨어와 API
lib/         인증(auth.js), 데이터 검증·공개 필터(state.js)
tools/       도트 스프라이트 생성기
```

이 저장소는 공개 저장소이므로 운영 데이터는 git 에 넣지 않고 Cloudflare KV(`STATE`)에 저장합니다.
비공개 데이터는 `/api/ops/*` 뒤에만 있고, 로그인 세션 없이는 401 을 돌려줍니다.

## 로컬 실행

```sh
npx wrangler pages dev site --kv STATE --binding OPS_PASSWORD=원하는비밀번호
```

## 배포 (Cloudflare Pages)

```sh
npx wrangler kv namespace create STATE        # 출력된 id 를 wrangler.toml 에 넣고 주석 해제
npx wrangler pages project create coop-universe --production-branch main
npx wrangler pages secret put OPS_PASSWORD --project-name coop-universe
npx wrangler pages deploy
```

`OPS_PASSWORD` 가 없으면 운영 화면은 열리지 않습니다. 비밀번호를 바꾸면 기존 로그인은 모두 풀립니다.
