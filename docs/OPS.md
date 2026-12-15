# 운영: 관측 · WAF

## 환경변수 (Vercel → Settings → Environment Variables)

| 이름 | 용도 | 비고 |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry 오류 수집 (브라우저+서버) | 비우면 비활성 |
| `SENTRY_ORG` / `SENTRY_PROJECT` | 소스맵 업로드 대상 | 빌드 시 사용 |
| `SENTRY_AUTH_TOKEN` | 소스맵 업로드 토큰 | **서버 전용**, `NEXT_PUBLIC_` 금지 |
| `NEXT_PUBLIC_FARO_URL` | Grafana Faro 수집 URL | 비우면 비활성 |

`NEXT_PUBLIC_*`는 빌드 때 번들에 들어가므로 값을 바꾸면 **재배포**해야 한다.

## 수집 정책 (개인정보)
- Sentry: 쿠키·헤더·요청 본문·쿼리·사용자 정보 수집 끔 (`dataCollection`).
- 이벤트에는 연결 상태 같은 운영 정보만 넣는다 (`src/lib/telemetry.ts`).
- 닉네임, 이메일 등 식별 정보를 이벤트·메시지에 넣지 않는다.

## 연결 문제 감지
뷰어가 실시간 연결을 잃으면 `realtime_disconnected` 경고가 Sentry에 남고,
연결되면 `realtime_connected` 이벤트가 Faro/Sentry breadcrumb에 남는다.

## Grafana Cloud (Faro)
Grafana Cloud → Frontend Observability → 앱 생성(Web) → 표시되는 collector URL을 `NEXT_PUBLIC_FARO_URL`에 넣는다.
서버 측 가용성은 Synthetic Monitoring으로 `https://<도메인>/` 체크(1~5분 간격)를 추가한다.

## Cloudflare WAF
Cloudflare 앞단은 **Next 앱(Vercel)만** 보호한다. 실시간(WebSocket)·로그인(Supabase Auth)·이미지(Storage)는
브라우저가 `*.supabase.co`로 직접 접속하므로 Cloudflare를 거치지 않는다.

1. DNS: Vercel을 가리키는 레코드를 프록시(주황 구름)로 켠다.
2. SSL/TLS: **Full (strict)**.
3. Speed → Optimization: **Rocket Loader, Auto Minify, Email Obfuscation 끔** (하이드레이션을 깨뜨릴 수 있음).
4. Security → WAF: Managed Rules 켜기, Bot Fight Mode 켜기.
5. 레이트 리밋 (어드민 경로만):
   - 식: `http.request.uri.path eq "/api/session/command"`
   - 기준: IP, 10초당 20회 초과 시 차단 (1분)
6. (선택) `/admin`에 대해 한국 외 접속 Managed Challenge:
   - 식: `starts_with(http.request.uri.path, "/admin") and ip.geoip.country ne "KR"`
7. **뷰어(`/`)에는 IP 기준 레이트 리밋을 걸지 않는다.** 행사장 와이파이는 같은 IP로 다수가 접속한다.
8. 로그인(`signInWithPassword`)은 브라우저 → Supabase 직접 호출이라 Cloudflare 규칙으로 막을 수 없다.
   Supabase 대시보드 Authentication → Rate Limits와 신규 가입 비활성화로 대응한다.

## 반응(이모지) 켜기/끄기

서버(cron `flush-reactions`)는 프로덕션에서 상시 켜 둔다(2026-12-15, 행사 직전 변수를 없애기 위해). UI는 `NEXT_PUBLIC_REACTIONS_ENABLED=1`(Vercel 환경변수, 빌드 시 반영)일 때만 보인다.

- 켜기: `npx supabase db query --remote --yes "select cron.schedule('flush-reactions', '1 seconds', 'select public.flush_reactions()')"` 후, Vercel에 `NEXT_PUBLIC_REACTIONS_ENABLED=1` 설정하고 재배포.
- 끄기: `npx supabase db query --remote --yes "select cron.unschedule('flush-reactions')"` 후 환경변수를 지우고 재배포.
- cron 작업은 1초마다 계속 도므로, 행사가 없는 기간에는 꺼 두는 것을 권장한다.
