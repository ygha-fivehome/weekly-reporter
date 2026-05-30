/**
 * PIN 시드 스크립트
 * 사용법: node src/db/seed-pins.js
 *
 * users 테이블에 각 팀원의 PIN을 bcrypt 해시로 저장합니다.
 * DB 스키마 적용 후 처음 한 번만 실행하세요.
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const db     = require('./index');

const USERS_WITH_PIN = [
  { email: 'minjun@company.com',  pin: '1234' },
  { email: 'seoyeon@company.com', pin: '2345' },
  { email: 'junhyuk@company.com', pin: '3456' },
  { email: 'daeeun@company.com',  pin: '4567' },
  { email: 'woosung@company.com', pin: '5678' },
  { email: 'manager@company.com', pin: '0000' },
];

async function seed() {
  console.log('PIN 해시 생성 중...');
  for (const u of USERS_WITH_PIN) {
    const hash = await bcrypt.hash(u.pin, 10);
    const { rowCount } = await db.query(
      `UPDATE users SET pin_hash = $1 WHERE email = $2`,
      [hash, u.email]
    );
    if (rowCount === 0) {
      console.warn(`  [건너뜀] ${u.email} — 사용자를 찾을 수 없음`);
    } else {
      console.log(`  [완료] ${u.email} → PIN ${u.pin} 저장`);
    }
  }
  console.log('\n완료! 이제 서버를 실행할 수 있습니다.');
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
