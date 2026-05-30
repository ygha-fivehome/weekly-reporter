# CLAUDE.md — 주간 보고 시스템

## 행동 규칙 (반드시 따를 것)

### 작업 전
- 요구사항이 불명확하거나 두 가지 이상 해석이 가능하면 **코딩 전에 반드시 질문**하라. 추측으로 진행하지 말 것.
- 큰 작업(새 화면, 새 API 그룹, DB 변경)은 시작 전에 **단계별 계획을 먼저 설명**하고 승인을 받은 뒤 진행하라.
- 기존 파일을 파악하지 않고 덮어쓰지 말 것. 수정 전에 항상 해당 파일을 읽어라.

### 테스트 우선 (TDD)
- 새 기능을 구현하기 전에 **테스트 코드를 먼저 작성**하라.
- 테스트가 실패하는 것을 확인한 뒤 구현 코드를 작성하라.
- 구현 후 `npm test`로 전체 테스트가 통과하는지 확인하라.
- 테스트 없이 기능을 완료했다고 보고하지 말 것.

### 위험한 작업
- DB 스키마 변경(ALTER, DROP) → **반드시 사전 확인**
- 파일 대량 삭제 → **반드시 사전 확인**
- 운영 데이터에 영향을 주는 마이그레이션 → **반드시 사전 확인**
- `.env` 파일 직접 수정 → 절대 하지 말 것. `.env.example`만 수정하라.

### 작업 후
- 완료 후 변경 내용을 **한국어로 요약**하라 (어떤 파일을 수정했고 왜 수정했는지).
- 각 단계가 끝날 때마다 중간 결과를 보고하라. 모든 작업을 한 번에 끝내려 하지 말 것.
- 막히거나 예상과 다른 결과가 나오면 즉시 보고하고 다음 방향을 물어라.

---

## 프로젝트 개요

**목적**: 팀 주간 보고 웹 시스템
- 팀원: 매주 보고서 작성, 분기 KPI 목표 설정 및 주간 실적 입력, 본인 히스토리 조회
- 팀장: 팀 전체 제출 현황 모니터링, 분기 KPI 달성률 대시보드, 시범 운영 데이터 초기화

**인증 방식**: 이름 선택 → PIN 4자리 입력 → 서버 세션 (JWT 없음)

---

## 기술 스택

### 백엔드 (완료)
- Runtime: Node.js
- Framework: Express.js
- DB: PostgreSQL
- 인증: express-session + connect-pg-simple (세션을 PostgreSQL에 저장)
- PIN 저장: bcrypt 해시
- 폴더: `weekly-report-api/`

### 프론트엔드 (미완성 — 작업 필요)
- Framework: React + Vite
- 라우팅: React Router v6
- HTTP: Axios (withCredentials: true 필수 — 세션 쿠키 전송)
- 스타일: Tailwind CSS
- 폴더: `weekly-report-client/` (새로 생성 필요)

---

## 화면 목록 및 역할

### 공통
| 화면 | 경로 | 설명 |
|------|------|------|
| 로그인 | `/login` | 이름 선택 → PIN 4자리 입력. 역할(팀원/팀장)에 따라 자동 분기 |

### 팀원 (role: 'member')
| 화면 | 경로 | 설명 |
|------|------|------|
| 보고서 작성 | `/report/write` | 한 일·계획·이슈 입력, KPI 실적 입력, 임시저장/제출 |
| KPI 설정 | `/report/write` (탭) | 분기별 KPI 목표 항목·목표값·단위 설정 |
| 히스토리 | `/report/history` | 주차별 보고서 목록, 필터, 검색, 개인 통계 차트 |

### 팀장 (role: 'manager')
| 화면 | 경로 | 설명 |
|------|------|------|
| 주간 현황 | `/dashboard` (탭) | 팀원별 제출 상태, 이슈 목록, 제출률 차트 |
| KPI 현황 | `/dashboard` (탭) | 분기 KPI 달성률, 팀원별 카드, 항목별 차트 |
| 데이터 초기화 | `/dashboard` (버튼) | 시범→실제 운영 전환, "초기화" 입력 후 실행 |

---

## API 엔드포인트 (백엔드 완료)

### 인증 (공개 — 로그인 불필요)
```
GET  /api/auth/members   팀원 목록 (로그인 화면 이름 선택용)
POST /api/auth/login     { user_id, pin } → 세션 생성
POST /api/auth/logout    세션 삭제
```

### 보고서 (세션 필요)
```
GET    /api/reports                    내 보고서 목록 (?year, ?quarter)
GET    /api/reports/:yearWeek          특정 주차 상세 (예: 2025-W22)
POST   /api/reports                    저장/제출 (done[], plan[], issues[], kpi_actuals[])
PATCH  /api/reports/:id                수정
GET    /api/reports/team/all           팀 전체 목록 — 팀장 전용
GET    /api/reports/team/:userId/:yearWeek  팀원 보고서 상세 — 팀장 전용
```

### KPI (세션 필요)
```
GET  /api/kpi/goals      내 분기 KPI 목표 (?year, ?quarter)
PUT  /api/kpi/goals      분기 KPI 목표 저장 { year, quarter, goals[] }
GET  /api/kpi/actuals    내 분기 실적 (?year, ?quarter)
POST /api/kpi/actuals    주차 실적 저장 { report_id, actuals[] }
GET  /api/kpi/team       팀 전체 KPI 현황 — 팀장 전용 (?year, ?quarter)
```

### 관리 (팀장 전용)
```
GET    /api/admin/reset/preview   초기화 대상 건수 미리보기
DELETE /api/admin/reset           초기화 실행 { confirm: '초기화' }
GET    /api/admin/reset/logs      초기화 이력 조회
```

---

## DB 테이블 구조

```
users          id, name, email, pin_hash, role('member'|'manager'), team
reports        id, user_id(FK), year_week('2025-W22'), quarter('2025-Q2'), status('draft'|'submitted'), memo, submitted_at
report_tasks   id, report_id(FK), type('done'|'plan'), task_name, result_or_deadline, sort_order
report_issues  id, report_id(FK), level('low'|'mid'|'high'), content, sort_order
kpi_goals      id, user_id(FK), year, quarter('Q1'~'Q4'), name, target, unit, sort_order
kpi_actuals    id, kpi_goal_id(FK), report_id(FK), achieved — UNIQUE(kpi_goal_id, report_id)
reset_logs     id, executed_by(FK), deleted_*, kept_users, executed_at
user_sessions  sid, sess, expire  (connect-pg-simple 자동 관리)
```

---

## 개발 관례

### JavaScript 스타일
- `async/await` 사용, `.then()` 체인 지양
- 화살표 함수 사용
- CommonJS (`require` / `module.exports`) — 백엔드는 ESM으로 전환하지 말 것
- 변수명: camelCase, 상수: UPPER_SNAKE_CASE
- 줄 끝 세미콜론 사용

### 에러 처리
- 모든 async 라우트 핸들러: `try { ... } catch (e) { next(e); }` 패턴
- 에러 미들웨어가 `err.status`와 `err.message`를 JSON으로 반환
- 클라이언트에 DB 내부 오류 메시지 노출 금지

### 테스트
- 프레임워크: Jest + Supertest (백엔드), React Testing Library (프론트엔드)
- 실행: `npm test`
- 테스트 파일 위치: `src/__tests__/` 또는 파일명 `*.test.js`
- 커버리지 목표: 주요 API 엔드포인트 80% 이상
- 테스트 DB: `.env.test` 파일의 별도 DB 사용 (운영 DB 절대 사용 금지)

### 커밋 메시지
```
feat: 새 기능
fix: 버그 수정
chore: 설정, 패키지 변경
test: 테스트 추가/수정
refactor: 기능 변경 없는 코드 개선
docs: 문서 수정
```

### 환경변수
```
# .env (로컬, git 제외)
DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD
SESSION_SECRET
PORT
CLIENT_URL

# .env.test (테스트용 별도 DB)
DB_NAME=weekly_report_test
```

---

## 폴더 구조 (목표 상태)

```
프로젝트 루트/
├── weekly-report-api/        ← 백엔드 (완료)
│   ├── CLAUDE.md             ← 이 파일
│   ├── src/
│   │   ├── index.js
│   │   ├── db/
│   │   │   ├── index.js
│   │   │   ├── schema.sql
│   │   │   └── seed-pins.js
│   │   ├── middleware/auth.js
│   │   ├── routes/           auth.js, reports.js, kpi.js, admin.js
│   │   └── services/         reportService.js, kpiService.js, adminService.js
│   └── src/__tests__/        ← 테스트 파일 (작성 필요)
│
└── weekly-report-client/     ← 프론트엔드 (생성 필요)
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx            라우팅 설정
    │   ├── api/               axios 인스턴스 + API 호출 함수
    │   ├── pages/
    │   │   ├── LoginPage.jsx
    │   │   ├── ReportWritePage.jsx
    │   │   ├── ReportHistoryPage.jsx
    │   │   └── DashboardPage.jsx
    │   └── components/        공통 컴포넌트
    └── vite.config.js         API 프록시 설정 필요
```

---

## 지금 당장 해야 할 첫 번째 작업

아래 순서로 진행하되, 각 단계 완료 후 반드시 보고하고 다음 단계 승인을 받아라.

1. **백엔드 테스트 작성** — `src/__tests__/` 폴더 생성, 주요 API 엔드포인트 테스트 작성 후 `npm test` 통과 확인
2. **프론트엔드 프로젝트 생성** — `weekly-report-client/` Vite + React + Tailwind 초기화
3. **API 연결 레이어** — `src/api/` 폴더에 axios 인스턴스와 각 API 호출 함수 작성
4. **로그인 페이지** — `/api/auth/members` 로 이름 목록 불러오기, PIN 입력, 세션 연결
5. **역할 기반 라우팅** — 팀원 → `/report/write`, 팀장 → `/dashboard` 자동 분기

**시작하기 전에**: 백엔드 서버가 실행 중인지 확인하라 (`npm run dev` in `weekly-report-api/`).
