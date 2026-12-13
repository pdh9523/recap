# Recap 서비스 개발 계획 (Next.js + Supabase Realtime)

## 1. 목표

- 어드민이 **리캡(슬라이드형 콘텐츠)** 을 만들고,
- 접속한 유저(동시 30명 이내)가 **같은 화면을 실시간으로** 보며,
- 어드민이 **화면 전환·진행을 통제**한다. (라이브 상영 방식)

## 2. 확정된 결정

| 항목 | 결정 |
|---|---|
| 프레임워크 | Next.js (App Router, TypeScript) 단일 앱 |
| 배포 | Vercel |
| DB / 인증 / 실시간 | Supabase (Postgres, Auth, Realtime) |
| 규모 | 동시 30명 이내, 확장 계획 없음 (Postgres Changes 유지) |
| 입장 | 방 코드 없음. 루트(`/`)에서 현재 진행 중인 세션에 자동 입장 |
| UI | 웹이지만 **모바일 뷰 최적화(mobile-first)**. 데스크톱은 중앙 정렬된 모바일 폭 컨테이너 |
| 실시간 방식 | Postgres Changes(상태 전달) + Presence(접속자) |
| 유저 | 익명 접속 + 닉네임(선택). 유저 인터랙션(투표 등) 없음 |
| 어드민 | 1명. Supabase Auth 로그인 |
| 이미지 | Supabase Storage (public 버킷 `slide-images`) |
| 범위 제외 | 상영 종료 후 다시보기 (추후 검토) |

Vercel 함수는 WebSocket 서버를 호스팅할 수 없으므로, 연결 유지는 Supabase Realtime이 맡는다. Next.js는 HTTP 라우트만 담당한다.

## 3. 핵심 개념

| 용어 | 설명 |
|---|---|
| Recap | 슬라이드 묶음. 어드민이 생성/편집 |
| Slide | 화면 1장. 타입별 렌더링 |
| Session | Recap을 상영하는 라이브 인스턴스. 동시에 진행 중인 세션은 1개만 허용 |
| Viewer | 세션 접속 유저 (읽기 전용) |
| Admin | 세션을 제어하는 주체 |

Recap(콘텐츠)과 Session(실행 상태)은 분리한다. 같은 Recap을 여러 번 상영할 수 있다.

## 4. 아키텍처

```
Admin ──POST /api/sessions/:id/...──▶ Next Route Handler
                                        │ ① 어드민 인증 확인
                                        │ ② sessions 행 UPDATE (service_role)
                                        ▼
                                   Supabase Postgres
                                        │ ③ Postgres Changes
                                        ▼
                              Supabase Realtime ──WS──▶ Viewers (구독만)
                                        ▲
                                   Presence (접속자 수)
```

- **서버(DB)가 단일 진실 공급원.** 유저는 DB 상태를 구독해 렌더링만 한다.
- viewer는 쓰기 권한이 없다. 상태 변경은 Next 라우트에서만 일어난다.
- 신규/재접속 유저: 구독 후 `SELECT`로 현재 상태를 한 번 받아 동기화한다.
- 구독 직후 누락 방지: `SUBSCRIBED` 이후 스냅샷 조회, `version`이 더 큰 상태만 적용한다.

### 세션 상태

```ts
Session {
  id, recap_id,
  status: 'waiting' | 'live' | 'paused' | 'ended',
  current_slide_index: number,
  current_step: number,   // 슬라이드 내 단계(애니메이션)
  version: number,        // UPDATE마다 +1, 오래된 상태 무시용
  updated_at
}
```

### 어드민 명령 (REST)

- `POST /api/sessions/:id/goto` { slideIndex, step? }
- `POST /api/sessions/:id/next` / `prev`
- `POST /api/sessions/:id/status` { status }

모든 입력은 zod로 검증하고, 라우트에서 어드민 세션을 확인한다.

## 5. 데이터 모델 (Supabase / Postgres)

- `recaps` (id, title, description, created_by, created_at, updated_at)
- `slides` (id, recap_id, position, type, content jsonb, notes)
- `sessions` (id, recap_id, status, current_slide_index, current_step, version, started_at, ended_at)

### 이미지 저장 (Supabase Storage)

- 버킷 `slide-images`: **public** 읽기. 슬라이드 content에는 파일 경로만 저장하고 URL은 렌더 시 생성
- 업로드는 어드민만: Storage 정책으로 authenticated(어드민)만 INSERT/DELETE 허용
- 업로드 전 브라우저에서 리사이즈·압축 (최대 긴 변 약 1920px, WebP/JPEG) — 용량 절약, 로딩 속도
- 파일 크기/형식 제한: 클라이언트 + 버킷 설정(allowed mime types, file size limit)
- 상영 전 **프리로드**: viewer가 다음 슬라이드 이미지를 미리 불러와 전환 시 깜빡임 방지
- 슬라이드/리캡 삭제 시 고아 파일 정리

### RLS 정책

- `sessions`: anon SELECT 허용, 쓰기는 정책 없음 → service_role 전용
- `slides`, `recaps`: 어드민(authenticated)만 CRUD. viewer는 상영 중인 세션의 슬라이드만 SELECT 허용 (또는 세션 조회 API가 슬라이드를 함께 반환)
- 어드민 판별: `admins` 테이블 또는 `app_metadata.role = 'admin'`

## 6. 화면 구성

**유저 (`/`)**
- 진행 중인 세션이 없으면 대기 화면, 있으면 자동으로 라이브 슬라이드 → 종료 화면
- 모바일 세로 화면 기준 설계 (최대 폭 ~430px, 데스크톱에서는 중앙 정렬)
- 닉네임 입력은 Presence 표시용 선택 사항
- 연결 상태 표시

**어드민 (`/admin`)**
- 로그인
- 리캡 목록 / 생성 / 편집기 (슬라이드 추가·정렬·타입별 폼·미리보기)
- 세션 컨트롤 패널: 현재 화면 미리보기, 다음/이전, 썸네일 점프, 시작/일시정지/종료, 접속자 수, 입장 링크(루트 URL)/QR

슬라이드 렌더러는 뷰어·미리보기·편집기에서 **공용 컴포넌트**로 쓴다.

## 7. 디렉토리 구조 (예정)

```
recap/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                   # 유저 뷰어 (루트)
│  │  ├─ admin/                     # 대시보드
│  │  └─ api/sessions/[id]/...      # 어드민 명령
│  ├─ components/slides/            # 슬라이드 렌더러
│  ├─ lib/supabase/                 # browser / server / admin 클라이언트
│  └─ lib/schemas/                  # zod 스키마
├─ supabase/
│  ├─ migrations/                   # 테이블, RLS, realtime publication
│  └─ config.toml
├─ PLAN.md
└─ package.json
```

## 8. 개발 단계

**Phase 0 — 세팅**
- Next.js + TS + ESLint, Supabase 프로젝트 생성, Supabase CLI 로컬 환경, 환경변수

**Phase 1 — 실시간 코어 PoC** (가장 리스크가 큼)
- `sessions` 테이블 + RLS + realtime publication 설정
- 하드코딩 슬라이드로 뷰어 + 최소 컨트롤(다음/이전) 구현
- 여러 탭에서 동기화, 새로고침/늦은 접속 복구, 누락 보정(`version`) 검증

**Phase 2 — 인증과 리캡 CRUD**
- Supabase Auth 어드민 로그인, 라우트 보호
- recaps/slides CRUD, 슬라이드 타입 3~4개(제목/텍스트/이미지/통계)
- 편집기 UI, 순서 변경, 미리보기

**Phase 3 — 세션 통제**
- 세션 생성(동시 진행 1개 제약), 상태 전이(waiting→live→paused→ended)
- 컨트롤 패널, Presence 기반 접속자 수, 입장 링크(루트 URL)/QR

**Phase 4 — 다듬기**
- 전환 애니메이션, step 단위 진행, 키보드 단축키
- 연결 끊김/재연결 UX, 모바일 대응, 에러·로딩 상태

**Phase 5 — 배포**
- Vercel 연결, 환경변수, Supabase 운영 프로젝트와 마이그레이션 적용
- 실제 기기 여러 대로 리허설

## 9. 테스트 전략

- zod 스키마 및 상태 전이 로직 단위 테스트
- 라우트 핸들러: 인증 없는 요청 거부, 잘못된 입력 거부, `version` 증가 확인
- RLS: anon이 sessions를 쓸 수 없는지 검증
- Playwright E2E: 어드민 조작 → viewer 2명 화면 동기화, 새로고침 후 복구

## 10. 리스크와 대응

| 리스크 | 대응 |
|---|---|
| 무료 프로젝트 비활동 시 일시정지 | 상영 전 접속해 깨우기, 필요 시 유료 플랜 |
| 구독 직후 메시지 누락 | `SUBSCRIBED` 후 스냅샷 + `version` 비교 |
| Realtime 장애 | viewer에 짧은 폴링 폴백(수 초 간격) 옵션 |
| service_role 키 노출 | 서버 전용 환경변수, 클라이언트 번들 포함 금지 |

## 11. 확정된 요구사항 / 범위

- 유저 인터랙션 없음 → viewer는 순수 읽기 전용, Broadcast·응답 테이블 불필요
- 어드민 1명 → 동시 명령 충돌 처리 불필요 (`version` 증가만으로 충분)
- 방 코드 없음, 단일 진행 세션. 스케일 대응은 범위 밖
- 모바일 뷰 최적화가 기본 (viewer·어드민 모두)
- 다시보기는 현재 범위 밖. 단 `sessions`/`slides` 데이터는 종료 후에도 삭제하지 않아 추후 확장 가능
- 이미지 업로드 필요 → Supabase Storage 사용
