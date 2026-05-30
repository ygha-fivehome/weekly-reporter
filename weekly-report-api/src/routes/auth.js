const db = require('../db');

// PIN 로그인 — 비밀번호 없이 이름 + PIN 4자리로 인증
// POST /api/auth/login
// body: { user_id, pin }
async function login(req, res, next) {
  try {
    const { user_id, pin } = req.body;

    if (!user_id || !pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      return res.status(400).json({ error: 'user_id와 PIN 4자리가 필요합니다' });
    }

    const { rows: [user] } = await db.query(
      `SELECT id, name, role, team, pin_hash FROM users WHERE id = $1`,
      [user_id]
    );

    if (!user) {
      return res.status(401).json({ error: '사용자를 찾을 수 없습니다' });
    }

    // PIN 검증 (bcrypt 해시 비교)
    const bcrypt = require('bcrypt');
    const valid  = await bcrypt.compare(pin, user.pin_hash);
    if (!valid) {
      return res.status(401).json({ error: 'PIN이 올바르지 않습니다' });
    }

    // 세션에 사용자 정보 저장
    req.session.user = {
      id:   user.id,
      name: user.name,
      role: user.role,
      team: user.team,
    };

    res.json({
      user: { id: user.id, name: user.name, role: user.role, team: user.team },
    });
  } catch (e) { next(e); }
}

// 팀원 목록 조회 — 로그인 화면에서 이름 목록 표시용 (PIN 제외)
// GET /api/auth/members
async function members(req, res, next) {
  try {
    const { rows } = await db.query(
      `SELECT id, name, role, team,
              CASE role WHEN 'manager' THEN 'manager' ELSE 'member' END AS type
       FROM users
       ORDER BY role DESC, name`   /* 팀장 먼저 */
    );
    res.json(rows);
  } catch (e) { next(e); }
}

// 로그아웃
// POST /api/auth/logout
async function logout(req, res) {
  req.session.destroy();
  res.json({ ok: true });
}

module.exports = { login, members, logout };
