# 주간 보고 시스템 — 백엔드 API

## 프로젝트 구조
```
weekly-report-api/
├── src/
│   ├── index.js                  # 서버 진입점
│   ├── db/
│   │   ├── index.js              # PostgreSQL 연결 풀
│   │   ├── schema.sql            # DB 테이블 생성 DDL
│   │   └── seed-pins.js          # 팀원 PIN 초기 설정 스크립트
│   ├── middleware/
│   │   └── auth.js               # 세션 인증 + 역할 검사
│   ├── routes/
│   │   ├── auth.js               # 로그인 / 로그아웃 / 팀원 목록
│   │   ├── reports.js            # 보고서 CRUD
│   │   ├── kpi.js                # KPI 목표 / 실적
│   │   └── admin.js              # 데이터 초기화 (팀장 전용)
│   └── services/
│       ├── reportService.js      # 보고서 DB 쿼리 로직
│       ├── kpiService.js         # KPI DB 쿼리 로직
│       └── adminService.js       # 초기화 트랜잭션 + 감사 로그
├── .env.example
├── package.json
└── README.md
```

## 시작하기

### 1. 환경변수 설정
```bash
cp .env.example .env
# .env 파일에서 DB 정보와 SESSION_SECRET 수정
```

### 2. 패키지 설치
```bash
npm install
```

### 3. DB 스키마 적용
```bash
# DATABASE_URL 환경변수를 사용하는 경우
npm run db:migrate

# 또는 직접 psql 실행
psql -h localhost -U postgres -d weekly_report -f src/db/schema.sql
```

### 4. PIN 초기 설정
```bash
npm run db:seed-pins
# seed-pins.js 파일에서 각 팀원의 PIN 번호를 수정한 뒤 실행
```

### 5. 서버 실행
```bash
npm run dev    # 개발 (nodemon 자동 재시작)
npm start      # 운영
```

## 기본 PIN (seed-pins.js에서 변경 가능)
| 이름     | PIN  | 역할  |
|--------|------|-----|
| 김민준   | 1234 | 팀원  |
| 이서연   | 2345 | 팀원  |
| 박준혁   | 3456 | 팀원  |
| 최다은   | 4567 | 팀원  |
| 정우성   | 5678 | 팀원  |
| 최팀장   | 0000 | 팀장  |

## API 엔드포인트 요약

### 인증 (공개)
| 메서드 | 경로 | 설명 |
|------|------|------|
| GET  | /api/auth/members | 팀원 목록 조회 (로그인 화면용) |
| POST | /api/auth/login   | PIN 로그인 |
| POST | /api/auth/logout  | 로그아웃 |

### 보고서 (인증 필요)
| 메서드  | 경로 | 설명 |
|-------|------|------|
| GET   | /api/reports | 내 보고서 목록 |
| POST  | /api/reports | 보고서 저장/제출 |
| GET   | /api/reports/:yearWeek | 특정 주차 상세 |
| PATCH | /api/reports/:id | 보고서 수정 |
| GET   | /api/reports/team/all | 팀 전체 목록 (팀장) |

### KPI (인증 필요)
| 메서드 | 경로 | 설명 |
|------|------|------|
| GET  | /api/kpi/goals   | 내 분기 KPI 목표 조회 |
| PUT  | /api/kpi/goals   | 분기 KPI 목표 저장 |
| GET  | /api/kpi/actuals | 내 분기 실적 조회 |
| POST | /api/kpi/actuals | 주차 실적 저장 |
| GET  | /api/kpi/team    | 팀 전체 KPI 현황 (팀장) |

### 관리 (팀장 전용)
| 메서드  | 경로 | 설명 |
|-------|------|------|
| GET    | /api/admin/reset/preview | 초기화 대상 건수 미리보기 |
| DELETE | /api/admin/reset         | 데이터 초기화 실행 |
| GET    | /api/admin/reset/logs    | 초기화 이력 조회 |
