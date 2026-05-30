const request = require('supertest');
const app = require('../index');
const { createTestUsers, cleanTestUsers, MEMBER_PIN, MANAGER_PIN } = require('./helpers/db');

let member, manager;

beforeAll(async () => {
  ({ member, manager } = await createTestUsers());
});

afterAll(async () => {
  await cleanTestUsers();
});

// ── GET /api/auth/members ─────────────────────────────────────
describe('GET /api/auth/members', () => {
  it('팀원 목록을 배열로 반환한다', async () => {
    const res = await request(app).get('/api/auth/members');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('응답 항목에 id, name, role이 포함된다', async () => {
    const res = await request(app).get('/api/auth/members');
    const item = res.body[0];
    expect(item).toHaveProperty('id');
    expect(item).toHaveProperty('name');
    expect(item).toHaveProperty('role');
  });

  it('응답 항목에 pin_hash가 포함되지 않는다', async () => {
    const res = await request(app).get('/api/auth/members');
    res.body.forEach(u => expect(u).not.toHaveProperty('pin_hash'));
  });
});

// ── POST /api/auth/login ──────────────────────────────────────
describe('POST /api/auth/login', () => {
  it('올바른 PIN으로 팀원 로그인 성공 (200)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: member.id, pin: MEMBER_PIN });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: member.id, role: 'member' });
  });

  it('올바른 PIN으로 팀장 로그인 성공 (200)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: manager.id, pin: MANAGER_PIN });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: manager.id, role: 'manager' });
  });

  it('잘못된 PIN이면 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: member.id, pin: '9999' });
    expect(res.status).toBe(401);
  });

  it('존재하지 않는 user_id이면 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: '00000000-0000-0000-0000-000000000000', pin: '1234' });
    expect(res.status).toBe(401);
  });

  it('PIN이 4자리 숫자가 아니면 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: member.id, pin: 'abc' });
    expect(res.status).toBe(400);
  });

  it('user_id 누락 시 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ pin: '1234' });
    expect(res.status).toBe(400);
  });

  it('PIN 누락 시 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ user_id: member.id });
    expect(res.status).toBe(400);
  });
});

// ── POST /api/auth/logout ─────────────────────────────────────
describe('POST /api/auth/logout', () => {
  it('로그아웃 성공 후 ok: true 반환', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ user_id: member.id, pin: MEMBER_PIN });

    const res = await agent.post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('로그아웃 후 인증 필요 엔드포인트 접근 시 401', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ user_id: member.id, pin: MEMBER_PIN });
    await agent.post('/api/auth/logout');

    const res = await agent.get('/api/reports');
    expect(res.status).toBe(401);
  });
});
