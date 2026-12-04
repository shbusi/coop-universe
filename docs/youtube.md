# 유튜브 자동 업로드 (롱폼 · 숏폼)

트윈 농장 데이터로 매주 영상을 만들고 유튜브에 올립니다. 화면은 사이트의 `/studio` 페이지가 그리고,
GitHub Actions 가 그 화면을 녹화(Playwright) → mp4 변환(ffmpeg) → 업로드(YouTube Data API v3) 합니다.

```
/api/twin ──► site/game/story.js ──► /studio?ep=… ──► tools/render-video.mjs ──► tools/youtube-weekly.mjs ──► YouTube
 (트윈 데이터)   (궁금증 → 에피소드 계획)  (재생 화면)        (녹화 · mp4)                 (중복 확인 · 업로드)
```

## 무엇이 만들어지나

| 형식 | 크기 | 길이 | 구조 |
|---|---|---|---|
| 숏폼 | 1080×1920 | 10~20초 | 첫 2~3초 질문 → 짧은 기다림 → 공개 → 다음 고리(다음 부화일) |
| 롱폼 | 1920×1080 | 약 2분 이상 | 콜드 오픈(답 없이 질문) → 닭들 → 부화기 → 이번 주 공개 → 다음 주 고리 · 챕터 자동 |

숏폼 종류: 부화 결과(예상 대비 몇 마리) · 희귀 개체 공개(1/8 · 1/32) · 검란(살아 있는 알) · 부화 카운트다운(댓글 예상 유도).

- 이번 주에 공개할 일이 하나도 없으면 롱폼을 만들지 않습니다. 같은 화면을 반복하는 영상은
  유튜브의 "반복 · 대량 생산 콘텐츠" 정책에 걸려 수익화가 막힐 수 있습니다.
- 영상 설명 마지막 줄 `ep:<id>` 로 이미 올린 에피소드를 알아보고 다시 올리지 않습니다.
- 소리는 무음 트랙입니다. 음악은 저작권 확인이 된 것만 나중에 넣습니다.
- 미리보기: 사이트에서 `/studio` (목록) → 에피소드 선택 → ▶ Play. `?lang=ko` 로 언어 변경.

## 지금 상태

- 워크플로 `.github/workflows/youtube.yml`: 매주 토 23:17 UTC (일 08:17 KST).
- 저장소 변수 `SITE_URL` 이 없으면 **건너뜁니다**. 넣으면 영상만 만들어 Actions 아티팩트(`episodes`, 14일 보관)로 남깁니다.
- YouTube 비밀값 3개 + `YT_MADE_FOR_KIDS` 까지 넣어야 실제로 올립니다.

## 채널 주인이 할 일

> 키 · 토큰은 채팅에 붙여 넣지 말고 GitHub 화면에만 넣으세요.

1. **Google Cloud 프로젝트** — console.cloud.google.com 에서 새 프로젝트 → "YouTube Data API v3" 사용 설정.
2. **OAuth 동의 화면** — 외부(External), 앱 이름 · 지원 이메일. 테스트 사용자에 채널 Google 계정 추가.
   - 게시 상태가 "테스트" 이면 refresh token 이 7일 뒤 만료됩니다. 계속 돌리려면 "프로덕션으로 게시"
     (자기 채널만 쓰는 용도라 검증 없이도 동작하지만 "확인되지 않은 앱" 경고가 뜹니다).
3. **OAuth 클라이언트** — 사용자 인증 정보 → OAuth 클라이언트 ID → 유형 "데스크톱 앱".
4. **refresh token 받기** — 자기 컴퓨터에서 한 번:
   ```
   YT_CLIENT_ID=… YT_CLIENT_SECRET=… node tools/youtube-auth.mjs
   ```
   나온 주소를 열고 **채널 계정**으로 승인 → 터미널에 refresh token 이 나옵니다.
5. **GitHub 설정** — 저장소 Settings → Secrets and variables → Actions
   - Secrets: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`
   - Variables:
     - `SITE_URL` — 예: `https://coop-universe.<계정>.workers.dev`
     - `YT_MADE_FOR_KIDS` — `true` 또는 `false`. **반드시 직접 정하세요.** 아동 대상이면 `true`
       (댓글 · 맞춤 광고 · 알림이 꺼집니다). 정하지 않으면 업로드하지 않습니다.
     - 선택: `YT_PRIVACY` (`private` 기본 · `unlisted` · `public`), `VIDEO_LANG` (`en` 기본), `YT_MAX_UPLOADS` (기본 4)
6. **첫 실행** — Actions → YouTube weekly → Run workflow (dry_run 체크) → 아티팩트로 영상 확인 →
   dry_run 해제하고 다시 실행.

## 알아 둘 제약

- **감사 전에는 비공개만**: 2020년 이후 만든 API 프로젝트는 YouTube API 감사(무료, 신청서)를 통과하기 전까지
  올린 영상이 모두 비공개로 잠깁니다. 처음에는 비공개로 올라간 영상을 YouTube Studio 에서 직접 공개로 바꾸거나,
  감사를 신청하세요 (support.google.com/youtube/contact/yt_api_form).
- **할당량**: 하루 10,000단위, 업로드 1편 ≈ 1,600단위 → 하루 최대 6편. 기본은 주 4편.
- **숏츠 판정**: 세로 영상 · 3분 이하면 유튜브가 숏츠로 분류합니다 (제목의 #Shorts 는 보조).
- **AI · 합성 표시**: 이 영상은 실제처럼 보이는 합성 장면이 아닌 픽셀 애니메이션이라 "변경 · 합성 콘텐츠" 표시 대상이 아닙니다.
  실사 합성을 넣게 되면 업로드 시 표시해야 합니다.

## 유저 플레이를 올리게 될 때 (2단계)

공동 닭장이 열리면 같은 엔진에 "투표 결과 · 내 배치 · 희귀 개체를 낳은 교배" 를 넣습니다. 그때는:

- 영상에 나오는 닉네임 · 닭 이름은 **본인 동의(설정의 체크박스)한 사람만**, 아니면 "어떤 플레이어" 로 표시.
- 13세 미만 이용자 데이터는 영상에 넣지 않습니다 (COPPA).
- 플레이어에게 "내 닭이 나온 영상" 링크를 보여 주면 공유 고리가 생깁니다.
