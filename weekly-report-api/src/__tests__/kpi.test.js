const request = require('supertest');
const app = require('../index');
const { createTestUsers, cleanTestUsers, MEMBER_PIN, MANAGER_PIN } = require('./helpers/db');

let member, manager;
let memberAgent, managerAgent;
let testGoalId, testReportId;

beforeAll(async () => {
  ({ member, manager } = await createTestUsers());

  memberAgent = request.agent(app);
  await memberAgent.post('/api/auth/login').send({ user_id: member.id, pin: MEMBER_PIN });

  managerAgent = request.agent(app);
  await managerAgent.post('/api/auth/login').send({ user_id: manager.id, pin: MANAGER_PIN });

  // actuals 테스트에 쓸 KPI 목표 미리 생성
  const goalsRes = await memberAgent.put('/api/kpi/goals').send({
    year: '2026',
    quarter: 'Q2',
    goals: [{ name: '테스트KPI', target: 100, unit: '건' }],
  });
  testGoalId = goalsRes.body[0].id;

  // actuals 테스트에 쓸 보고서 미리 생성
  const reportRes = await memberAgent.post('/api/reports').send({
    year_week: '2026-W20',
    quarter:   '2026-Q2',
    status:    'draft',
    memo:      '',
    done: [], plan: [], issues: [], kpi_actuals: [],
  });
  testReportId = reportRes.body.id;
});

afterAll(async () => {
  await cleanTestUsers();
});

// ── GET /api/kpi/goals ────────────────────────────────────────
describe('GET /api/kpi/goals', () => {
  it('비로그인 시 401', async () => {
    const res = await request(app).get('/api/kpi/goals?year=2026&quarter=Q2');
    expect(res.status).toBe(401);
  });

  it('분기 KPI 목표 목록 반환', async () => {
    const res = await memberAgent.get('/api/kpi/goals?year=2026&quarter=Q2');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toHaveProperty('name', '테스트KPI');
    expect(res.body[0]).toHaveProperty('target');
    expect(res.body[0]).toHaveProperty('unit');
  });

  it('목표가 없는 분기는 빈 배열 반환', async () => {
    const res = await memberAgent.get('/api/kpi/goals?year=2020&quarter=Q1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });
});

// ── PUT /api/kpi/goals ────────────────────────────────────────
describe('PUT /api/kpi/goals', () => {
  it('KPI 목표 저장 후 배열 반환', async () => {
    const res = await memberAgent.put('/api/kpi/goals').send({
      year: '2026',
      quarter: 'Q3',
      goals: [
        { name: 'KPI항목1', target: 50, unit: '%' },
        { name: 'KPI항목2', target: 200, unit: '만원' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toHaveProperty('name', 'KPI항목1');
  });

  it('빈 goals 배열로 PUT 시 기존 목표 전체 삭제', async () => {
    await memberAgent.put('/api/kpi/goals').send({ year: '2026', quarter: 'Q3', goals: [] });
    const res = await memberAgent.get('/api/kpi/goals?year=2026&quarter=Q3');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });
});

// ── GET /api/kpi/actuals ──────────────────────────────────────
describe('GET /api/kpi/actuals', () => {
  it('KPI 실적 목록 반환 (배열)', async () => {
    const res = await memberAgent.get('/api/kpi/actuals?year=2026&quarter=Q2');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

// ── POST /api/kpi/actuals ─────────────────────────────────────
describe('POST /api/kpi/actuals', () => {
  it('주차 KPI 실적 저장 성공 (201)', async () => {
    const res = await memberAgent.post('/api/kpi/actuals').send({
      report_id: testReportId,
      actuals: [{ kpi_goal_id: testGoalId, achieved: 42 }],
    });
    expect(res.status).toBe(201);
    expect(Array.isArray(res.body)).toBe(true);
    expect(parseFloat(res.body[0].achieved)).toBe(42);
  });

  it('동일 report_id + kpi_goal_id로 재저장 시 upsert(덮어쓰기)', async () => {
    const res = await memberAgent.post('/api/kpi/actuals').send({
      report_id: testReportId,
      actuals: [{ kpi_goal_id: testGoalId, achieved: 75 }],
    });
    expect(res.status).toBe(201);
    expect(parseFloat(res.body[0].achieved)).toBe(75);
  });
});

// ── GET /api/kpi/team (팀장 전용) ────────────────────────────
describe('GET /api/kpi/team', () => {
  it('팀원이 접근 시 403', async () => {
    const res = await memberAgent.get('/api/kpi/team?year=2026&quarter=Q2');
    expect(res.status).toBe(403);
  });

  it('팀장이 팀 전체 KPI 현황 조회 성공 (200)', async () => {
    const res = await managerAgent.get('/api/kpi/team?year=2026&quarter=Q2');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('비로그인 시 401', async () => {
    const res = await request(app).get('/api/kpi/team?year=2026&quarter=Q2');
    expect(res.status).toBe(401);
  });
});
