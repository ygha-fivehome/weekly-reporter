const bcrypt = require('bcrypt');
const { query } = require('../../db');

const TEST_MEMBER_EMAIL  = 'test-member@weekly-test.local';
const TEST_MANAGER_EMAIL = 'test-manager@weekly-test.local';
const MEMBER_PIN  = '1234';
const MANAGER_PIN = '5678';

async function createTestUsers() {
  await cleanTestUsers();

  const [memberHash, managerHash] = await Promise.all([
    bcrypt.hash(MEMBER_PIN, 4),
    bcrypt.hash(MANAGER_PIN, 4),
  ]);

  const { rows: [member] } = await query(
    `INSERT INTO users (name, email, pin_hash, role, team)
     VALUES ($1, $2, $3, 'member', '테스트팀') RETURNING *`,
    ['테스트팀원', TEST_MEMBER_EMAIL, memberHash]
  );

  const { rows: [manager] } = await query(
    `INSERT INTO users (name, email, pin_hash, role, team)
     VALUES ($1, $2, $3, 'manager', '테스트팀') RETURNING *`,
    ['테스트팀장', TEST_MANAGER_EMAIL, managerHash]
  );

  return { member, manager };
}

async function cleanTestUsers() {
  // reset_logs는 ON DELETE CASCADE가 없으므로 먼저 삭제
  await query(`
    DELETE FROM reset_logs
    WHERE executed_by IN (
      SELECT id FROM users WHERE email IN ($1, $2)
    )
  `, [TEST_MEMBER_EMAIL, TEST_MANAGER_EMAIL]);

  // users 삭제 시 CASCADE로 reports, kpi_goals 등 모두 삭제됨
  await query(
    `DELETE FROM users WHERE email IN ($1, $2)`,
    [TEST_MEMBER_EMAIL, TEST_MANAGER_EMAIL]
  );
}

module.exports = { createTestUsers, cleanTestUsers, MEMBER_PIN, MANAGER_PIN };
