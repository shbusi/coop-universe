# coop-universe

양계(품종닭·부화) · 농사 · 유튜브 · 게임을 하나의 세계관으로 묶는 프로젝트의 **청사진 공개 페이지**와 **운영 관리·평가 화면**입니다.

| 경로 | 누가 보나 | 내용 |
| --- | --- | --- |
| `/` | 모두 | 게임 소개 (다국어, 기본 영어) |
| `/blueprint` | 모두 | 프로젝트 청사진(한국어), 로드맵, 공개로 표시한 운영 일지·부화 기록 |
| `/support` | 모두 | 후원 결제 (PayPal, USD) — [미국 출시 체크리스트](docs/us-launch.md) |
| `/terms`, `/privacy` | 모두 | 이용약관 · 개인정보 처리방침 (영어 초안, 법률 검토 전) |
| `/world` | 모두 | 닭장 위치 고르기: 한국(브이월드 · 기상청) / 미국(OpenStreetMap · 미국 국립기상청), 낮 길이 · 날씨 · 산란 전망, 미국 주 팀 타일 지도 · 라이벌 · 주 박람회 시즌 (`/api/states`) |
| `/twin` 투표 · `/ops/community` | 모두 · 운영자 | 시청자 투표(짝짓기 · 이름 · 자유 선택, 실제 농장에서 실행) · 부화 예상 · 가장 잘 맞힌 주 · 입양 (`/api/community`, 설계 14장) |
| `/studio` | 모두 (검색 제외) | 유튜브 영상 화면: 이번 주 에피소드 목록 · 숏폼 1080×1920 / 롱폼 1920×1080 재생 (설정: `docs/youtube.md`) |
| `/events` · `/api/events` | 모두 | 시즌 종목(산란 · 울음 · 장애물 · 품평회, 싸움 없음) · 순위 · 주 컵. 운영자는 `/ops/community` 에서 기록 입력 (설계 15장) |
| `/twin` | 모두 | 디지털 트윈 농장: 공개 개체 · 부화기 진행 · 출생 증명 해시 |
| `/lab` | 모두 | 교배 실험실: 실제 닭 유전 규칙으로 새끼의 겉모습 확률 계산, 부모 관계에 따른 근교계수와 그 대가 (엔진 `site/game/genetics.js`, `pedigree.js`) |
| `/api/weather`, `/api/map/config` | 모두 | 지역 날씨 (KV 30분 캐시), 게임 지도용 브이월드 키 (`VWORLD_GAME_KEY`, 없으면 `VWORLD_KEY`) |
| `/api/pay/config` · `order` · `capture` | 모두 | PayPal 주문 생성 · 확정 (금액은 서버 고정, 개인 정보 미보관) |
| `/api/twin` | 모두 (CORS) | 게임과 외부 도구용 트윈 데이터 JSON — 계약은 [게임 기획서](docs/game-design.md) 7장 |
| `/ops` | 운영자만 (비밀번호) | 요약, 부지 선정, 로드맵 관리, 운영 일지, 부화 배치와 개체(디지털 트윈), 품종 평가 (시세 · 영상 조회수 기록), 월간 평가 |

공개 게임 페이지(`/`, `/world`, `/lab`, `/twin`, `/events`, `/support`)는 영어 · 스페인어 · 중국어(간체) · 타갈로그어 · 베트남어 · 한국어를 지원합니다.
브라우저 언어로 자동 선택하고, 위쪽 메뉴에서 바꿀 수 있습니다 (`site/i18n/*.js`, 기준은 `en.js`).

운영 화면에서 항목마다 **공개** 체크를 켜면 청사진 페이지에 나타납니다. 월간 평가, 품종 평가, 부지 선정은 공개되지 않습니다.

## 부지 선정 (운영 화면)

후보지마다 **필수 조건**(가축사육제한구역 아님, 맹지 아님, 축사·창고 건축 가능, 보호구역 규제 없음, 전기 인입 가능)을
미확인 → 통과 → 불가로 표시하고, 8개 기준을 하트 1~5개로 평가합니다. 총점은 기준별 가중치(0~5)를 곱한 백분율이며,
필수 조건에 불가가 하나라도 있으면 점수와 관계없이 순위 뒤로 갑니다. 부지 정보는 공개 페이지에 나가지 않습니다.

위성지도: 후보지 좌표는 지도 클릭, 핀 끌기, 또는 `위도, 경도` 붙여넣기로 저장합니다. 핀을 누르면 200m·500m·1km 반경을,
`거리 재기`로 민가·도로까지 거리를 확인할 수 있고, 카카오맵·로드뷰·구글 위성 바로가기를 제공합니다.
지도는 [Leaflet](https://leafletjs.com)(BSD-2, `site/assets/vendor/leaflet/`)과 Esri World Imagery 위성 타일,
OpenStreetMap 타일을 씁니다.

### 공공 데이터 연동

| 출처 | 쓰는 곳 | 비밀값 |
| --- | --- | --- |
| 브이월드 (국토교통부) | 위성·하이브리드·지적도 레이어, 지번 검색, 지도 클릭 필지 조사 (지목·면적·소유구분, 토지이용계획, 개별공시지가, 주변 건물) | `VWORLD_KEY`, `VWORLD_DOMAIN`(키에 등록한 서비스 URL) |
| 공공데이터포털 — 국토교통부 토지 매매 실거래가 | 읍·면·동 / 지목별 평당 시세, 필지 환산가 | `DATA_GO_KR_KEY` (일반 인증키, Decoding) |

- 브이월드는 해외 IP 를 막는 경우가 있어 **운영자 브라우저가 직접 호출**하고, 실패하면 `/api/ops/vworld` 로 서버를 거쳐 다시 시도합니다.
  브이월드 키는 등록 도메인에서만 동작하는 지도용 키라 로그인한 운영 화면에만 전달됩니다.
- 실거래가는 서버(`/api/ops/landtrade`)에서만 호출하고 월별 결과를 KV 에 7일 보관합니다.
- 키가 없어도 동작합니다: Esri 위성 + OpenStreetMap 건물(누락 많음)로 대신하고 화면에 상태를 표시합니다.
- 필지 조사 결과로 후보지를 추가하면 가축사육제한구역(토지이용계획)·보호구역 여부를 필수 조건에, 가장 가까운 건물 거리를 민가 점수에 자동 반영합니다.
  **조례상 사육제한 거리는 토지이용계획에 나오지 않을 수 있으므로 시·군청 확인이 필요합니다.**

```sh
npx wrangler pages secret put VWORLD_KEY --project-name coop-universe
npx wrangler pages secret put VWORLD_DOMAIN --project-name coop-universe   # 예: https://coop-universe.pages.dev
npx wrangler pages secret put DATA_GO_KR_KEY --project-name coop-universe
```

로컬 실행 시에는 `.dev.vars` 파일(커밋 금지)에 같은 이름으로 넣습니다.

## 디자인

도트아트 테마입니다. 스프라이트는 `tools/make_sprites.py` 의 문자 그리드로 정의하고 SVG 로 생성합니다
(`python3 tools/make_sprites.py` → `site/assets/px/`). 미국 주 지도는 미국 인구조사국 경계(공공 영역)를 [us-atlas](https://github.com/topojson/us-atlas)(ISC)의 Albers USA 투영으로 쓴 것입니다 (`node tools/make_us_map.mjs` → `site/game/us-map.js`). 글꼴은 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를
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

## 테스트

```bash
node --test tests/*.test.mjs   # 유전 · 혈통 엔진, 이야기 엔진 · 유튜브 클라이언트(가짜 응답), 다국어 사전, PayPal(가짜 응답), 카르마 원전 참고 자료(content/, 서빙 안 함)
```
