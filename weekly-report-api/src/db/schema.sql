-- ============================================================
-- 주간 보고 시스템 — PostgreSQL 스키마
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. 사용자 ──────────────────────────────────────────────
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(50)  NOT NULL,
  email       VARCHAR(255) NOT NULL UNIQUE,
  pin_hash      VARCHAR(255) NOT NULL,   -- bcrypt(PIN 4자리)
  role        VARCHAR(10)  NOT NULL CHECK (role IN ('member','manager')),
  team        VARCHAR(100),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ── 2. 주간 보고서 ─────────────────────────────────────────
CREATE TABLE reports (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year_week    VARCHAR(10)  NOT NULL,           -- e.g. '2025-W22'
  quarter      VARCHAR(7)   NOT NULL,           -- e.g. '2025-Q2'
  status       VARCHAR(10)  NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted')),
  memo         TEXT,
  submitted_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year_week)
);

-- ── 3. 보고서 업무 항목 (한 일 / 계획) ────────────────────
CREATE TABLE report_tasks (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id           UUID         NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  type                VARCHAR(10)  NOT NULL CHECK (type IN ('done','plan')),
  task_name           TEXT         NOT NULL,
  result_or_deadline  TEXT,
  sort_order          SMALLINT     NOT NULL DEFAULT 0
);

-- ── 4. 이슈 / 블로커 ───────────────────────────────────────
CREATE TABLE report_issues (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id  UUID        NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  level      VARCHAR(5)  NOT NULL CHECK (level IN ('low','mid','high')),
  content    TEXT        NOT NULL,
  sort_order SMALLINT    NOT NULL DEFAULT 0
);

-- ── 5. 분기별 KPI 목표 ────────────────────────────────────
CREATE TABLE kpi_goals (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year       CHAR(4)      NOT NULL,             -- e.g. '2025'
  quarter    VARCHAR(2)   NOT NULL CHECK (quarter IN ('Q1','Q2','Q3','Q4')),
  name       VARCHAR(100) NOT NULL,
  target     NUMERIC(10,2) NOT NULL,
  unit       VARCHAR(20)  NOT NULL,
  sort_order SMALLINT     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year, quarter, name)
);

-- ── 6. 주차별 KPI 실적 ────────────────────────────────────
CREATE TABLE kpi_actuals (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kpi_goal_id  UUID          NOT NULL REFERENCES kpi_goals(id) ON DELETE CASCADE,
  report_id    UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  achieved     NUMERIC(10,2) NOT NULL DEFAULT 0,
  recorded_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE (kpi_goal_id, report_id)
);

-- ── 인덱스 ────────────────────────────────────────────────
CREATE INDEX idx_reports_user_id    ON reports(user_id);
CREATE INDEX idx_reports_year_week  ON reports(year_week);
CREATE INDEX idx_reports_quarter    ON reports(quarter);
CREATE INDEX idx_report_tasks_report_id  ON report_tasks(report_id);
CREATE INDEX idx_report_issues_report_id ON report_issues(report_id);
CREATE INDEX idx_kpi_goals_user_quarter  ON kpi_goals(user_id, year, quarter);
CREATE INDEX idx_kpi_actuals_goal_id     ON kpi_actuals(kpi_goal_id);

-- ── 7. 초기화 이력 (감사 로그) ───────────────────────────
CREATE TABLE reset_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  executed_by     UUID        NOT NULL REFERENCES users(id),
  deleted_reports INT         NOT NULL DEFAULT 0,
  deleted_tasks   INT         NOT NULL DEFAULT 0,
  deleted_issues  INT         NOT NULL DEFAULT 0,
  deleted_goals   INT         NOT NULL DEFAULT 0,
  deleted_actuals INT         NOT NULL DEFAULT 0,
  kept_users      INT         NOT NULL DEFAULT 0,
  executed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ── 8. 서버 세션 저장소 (connect-pg-simple 자동 생성 가능) ──
CREATE TABLE IF NOT EXISTS user_sessions (
  sid     VARCHAR    NOT NULL PRIMARY KEY,
  sess    JSON       NOT NULL,
  expire  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON user_sessions(expire);

-- ── 샘플 데이터 ───────────────────────────────────────────
-- PIN은 아래 seed 스크립트(seed-pins.js)로 bcrypt 해시 후 삽입하세요.
-- 예시 PIN: 김민준=1234, 이서연=2345, 박준혁=3456, 최팀장=0000
INSERT INTO users (name, email, pin_hash, role, team) VALUES
  ('김민준', 'minjun@company.com',   '$2b$10$PLACEHOLDER_RUN_SEED', 'member',  '개발팀'),
  ('이서연', 'seoyeon@company.com',  '$2b$10$PLACEHOLDER_RUN_SEED', 'member',  '개발팀'),
  ('박준혁', 'junhyuk@company.com',  '$2b$10$PLACEHOLDER_RUN_SEED', 'member',  '개발팀'),
  ('최다은', 'daeeun@company.com',   '$2b$10$PLACEHOLDER_RUN_SEED', 'member',  '개발팀'),
  ('정우성', 'woosung@company.com',  '$2b$10$PLACEHOLDER_RUN_SEED', 'member',  '개발팀'),
  ('최팀장', 'manager@company.com',  '$2b$10$PLACEHOLDER_RUN_SEED', 'manager', '개발팀');
