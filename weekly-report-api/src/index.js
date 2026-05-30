if (process.env.NODE_ENV !== 'test') require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const session      = require('express-session');
const pgSession    = require('connect-pg-simple')(session);
const { pool }     = require('./db');

const authMiddleware = require('./middleware/auth');
const { login, members, logout } = require('./routes/auth');
const reportsRouter  = require('./routes/reports');
const kpiRouter      = require('./routes/kpi');
const adminRouter    = require('./routes/admin');

const app  = express();
const PORT = process.env.PORT || 4000;

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true,   // 세션 쿠키를 위해 필수
}));
app.use(express.json());

// ── 세션 설정 ─────────────────────────────────────────────
app.use(session({
  store: new pgSession({ pool, tableName: 'user_sessions' }),
  secret: process.env.SESSION_SECRET || 'dev-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge:   7 * 24 * 60 * 60 * 1000,   // 7일
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  },
}));

// ── 공개 엔드포인트 (로그인 전 접근 가능) ────────────────
app.get ('/api/auth/members', members);   // 팀원 목록 (이름 선택용)
app.post('/api/auth/login',   login);
app.post('/api/auth/logout',  logout);

// ── 인증 필요 엔드포인트 ──────────────────────────────────
app.use('/api/reports', authMiddleware, reportsRouter);
app.use('/api/kpi',     authMiddleware, kpiRouter);
app.use('/api/admin',   authMiddleware, adminRouter);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || '서버 오류' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`서버 실행 중: http://localhost:${PORT}`));
}
module.exports = app;
