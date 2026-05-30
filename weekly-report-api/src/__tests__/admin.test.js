const request = require('supertest');
const app = require('../index');
const { createTestUsers, cleanTestUsers, MEMBER_PIN, MANAGER_PIN } = require('./helpers/db');

let member, manager;
let memberAgent, managerAgent;

beforeAll(async () => {
  ({ member, manager } = await createTestUsers());

  memberAgent = request.agent(app);
  await memberAgent.post('/api/auth/login').send({ user_id: member.id, pin: MEMBER_PIN });

  managerAgent = request.agent(app);
  await managerAgent.post('/api/auth/login').send({ user_id: manager.id, pin: MANAGER_PIN });

  // preview 테스트에 데이터가 있도록 보고서 1건 생성
  await memberAgent.post('/api/reports').send({
    year_week: '2026-W10',
    quarter:   '2026-Q1',
    status:    'draft',
    memo:      '어드민 테스트용',
    done:      [{ task: '업무', result: '완료' }],
    plan:      [],
    issues:    [],
    kpi_actuals: [],
  });
});

afterAll(async () => {
  await cleanTestUsers();
});

// ── GET /api/admin/reset/preview ──────────────────────────────
describe('GET /api/admin/reset/preview', () => {
  it('비로그인 접근 시 401', async () => {
    const res = await request(app).get('/api/admin/reset/preview');
    expect(res.status).toBe(401);
  });

  it('팀원 접근 시 403', async () => {
    const res = await memberAgent.get('/api/admin/reset/preview');
    expect(res.status).toBe(403);
  });

  it('팀장: 초기화 대상 건수 미리보기 (200)', async () => {
    const res = await managerAgent.get('/api/admin/reset/preview');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('to_delete');
    expect(res.body).toHaveProperty('to_keep');
    expect(res.body.to_delete).toHaveProperty('reports');
    expect(res.body.to_keep).toHaveProperty('member_accounts');
  });

  it('데이터가 있으면 reports 건수가 0보다 크다', async () => {
    const res = await managerAgent.get('/api/admin/reset/preview');
    expect(res.body.to_delete.reports).toBeGreaterThan(0);
  });
});

// ── DELETE /api/admin/reset ───────────────────────────────────
describe('DELETE /api/admin/reset', () => {
  it('비로그인 접근 시 401', async () => {
    const res = await request(app).delete('/api/admin/reset').send({ confirm: '초기화' });
    expect(res.status).toBe(401);
  });

  it('팀원 접근 시 403', async () => {
    const res = await memberAgent.delete('/api/admin/reset').send({ confirm: '초기화' });
    expect(res.status).toBe(403);
  });

  it('confirm 문구가 잘못되면 400', async () => {
    const res = await managerAgent.delete('/api/admin/reset').send({ confirm: '삭제' });
    expect(res.status).toBe(400);
  });

  it('confirm 누락 시 400', async () => {
    const res = await managerAgent.delete('/api/admin/reset').send({});
    expect(res.status).toBe(400);
  });

  it('올바른 confirm으로 초기화 성공 (200)', async () => {
    const res = await managerAgent.delete('/api/admin/reset').send({ confirm: '초기화' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('deleted');
    expect(res.body).toHaveProperty('kept');
  });

  it('초기화 후 보고서가 0건이 된다', async () => {
    const preview = await managerAgent.get('/api/admin/reset/preview');
    expect(preview.body.to_delete.reports).toBe(0);
  });
});

// ── GET /api/admin/reset/logs ─────────────────────────────────
describe('GET /api/admin/reset/logs', () => {
  it('비로그인 접근 시 401', async () => {
    const res = await request(app).get('/api/admin/reset/logs');
    expect(res.status).toBe(401);
  });

  it('팀원 접근 시 403', async () => {
    const res = await memberAgent.get('/api/admin/reset/logs');
    expect(res.status).toBe(403);
  });

  it('팀장: 초기화 이력 목록 조회 성공 (200)', async () => {
    const res = await managerAgent.get('/api/admin/reset/logs');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toHaveProperty('executed_by_name');
  });
});
