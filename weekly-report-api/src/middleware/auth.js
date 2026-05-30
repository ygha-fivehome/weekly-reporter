// 세션 기반 인증 미들웨어 — JWT 없이 서버 세션으로 관리
function authMiddleware(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: '로그인이 필요합니다' });
  }
  req.user = req.session.user;
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: '권한이 없습니다' });
    }
    next();
  };
}

module.exports = authMiddleware;
module.exports.requireRole = requireRole;
