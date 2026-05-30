const request = require('supertest');
const app = require('../index');
const { createTestUsers, cleanTestUsers, MEMBER_PIN, MANAGER_PIN } = require('./helpers/db');

let member, manager;
let memberAgent, managerAgent;
let preCreatedReportId;

const REPORT_PAYLOAD = {
  year_week: '2026-W01',
  quarter:   '2026-Q1',
  status:    'draft',
  memo:      '사전 생성 보고서',
  done:      [{ task: '업무A', result: '완료A' }],
  plan:      [{ task: '업무B', deadline: '2026-01-10' }],
  issues:    [{ level: 'low', content: '이슈A' }],
  kpi_actuals: [],
};

beforeAll(async () => {
  ({ member, manager } = await createTestUsers());

  memberAgent = request.agent(app);
  await memberAgent.post('/api/auth/login').send({ user_id: member.id, pin: MEMBER_PIN });

  managerAgent = request.agent(app);
  await managerAgent.post('/api/auth/login').send({ user_id: manager.id, pin: MANAGER_PIN });

  // GET/PATCH 테스트에 쓸 보고서 미리 생성
  const res = await memberAgent.post('/api/reports').send(REPORT_PAYLOAD);
  preCreatedReportId = res.body.id;
});

afterAll(async () => {
  await cleanTestUsers();
});

// ── GET /api/reports ──────────────────────────────────────────
describe('GET /api/reports', () => {
  it('비로그인 접근 시 401', async () => {
    const res = await request(app).get('/api/reports');
    expect(res.status).toBe(401);
  });

  it('내 보고서 목록을 배열로 반환한다', async () => {
    const res = await memberAgent.get('/api/reports');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('year 쿼리 필터가 동작한다', async () => {
    const res = await memberAgent.get('/api/reports?year=2026');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

// ── POST /api/reports ─────────────────────────────────────────
describe('POST /api/reports', () => {
  it('보고서 임시저장 성공 (201)', async () => {
    const res = await memberAgent.post('/api/reports').send({
      year_week: '2026-W02',
      quarter:   '2026-Q1',
      status:    'draft',
      memo:      '새 보고서',
      done:      [{ task: '업무X', result: '결과X' }],
      plan:      [],
      issues:    [{ level: 'high', content: '중요 이슈' }],
      kpi_actuals: [],
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('year_week', '2026-W02');
    expect(res.body).toHaveProperty('status', 'draft');
    expect(res.body.done).toHaveLength(1);
    expect(res.body.issues).toHaveLength(1);
  });

  it('같은 year_week로 재POST 시 upsert(덮어쓰기)된다', async () => {
    const res = await memberAgent.post('/api/reports').send({
      year_week: '2026-W02',
      quarter:   '2026-Q1',
      status:    'submitted',
      memo:      '수정된 내용',
      done:      [],
      plan:      [],
      issues:    [],
      kpi_actuals: [],
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('status', 'submitted');
    expect(res.body.done).toHaveLength(0);
  });
});

// ── GET /api/reports/:yearWeek ────────────────────────────────
describe('GET /api/reports/:yearWeek', () => {
  it('특정 주차 보고서 상세 조회 성공', async () => {
    const res = await memberAgent.get('/api/reports/2026-W01');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('year_week', '2026-W01');
    expect(res.body).toHaveProperty('done');
    expect(res.body).toHaveProperty('plan');
    expect(res.body).toHaveProperty('issues');
    expect(res.body).toHaveProperty('kpi_actuals');
  });

  it('존재하지 않는 주차는 404', async () => {
    const res = await memberAgent.get('/api/reports/2026-W99');
    expect(res.status).toBe(404);
  });
});

// ── PATCH /api/reports/:id ────────────────────────────────────
describe('PATCH /api/reports/:id', () => {
  it('보고서 상태를 submitted으로 변경한다', async () => {
    const res = await memberAgent
      .patch(`/api/reports/${preCreatedReportId}`)
      .send({ status: 'submitted', memo: '최종 제출' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'submitted');
  });
});

// ── 팀장 전용 ─────────────────────────────────────────────────
describe('팀장 전용 엔드포인트', () => {
  it('팀원이 GET /api/reports/team/all 접근 시 403', async () => {
    const res = await memberAgent.get('/api/reports/team/all');
    expect(res.status).toBe(403);
  });

  it('팀장이 GET /api/reports/team/all 성공 (200)', async () => {
    const res = await managerAgent.get('/api/reports/team/all');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('팀장이 특정 팀원 보고서 상세 조회 성공', async () => {
    const res = await managerAgent.get(`/api/reports/team/${member.id}/2026-W01`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('year_week', '2026-W01');
  });

  it('비로그인 상태로 팀장 엔드포인트 접근 시 401', async () => {
    const res = await request(app).get('/api/reports/team/all');
    expect(res.status).toBe(401);
  });
});
