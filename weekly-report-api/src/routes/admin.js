const router  = require('express').Router();
const service = require('../services/adminService');
const { requireRole } = require('../middleware/auth');

// 이 라우터의 모든 엔드포인트는 팀장(manager) 전용
router.use(requireRole('manager'));

// ── 초기화 사전 확인: 삭제될 건수 미리 조회 ─────────────
// GET /api/admin/reset/preview
router.get('/reset/preview', async (req, res, next) => {
  try {
    const preview = await service.getResetPreview();
    res.json(preview);
  } catch (e) { next(e); }
});

// ── 실제 초기화 실행 ─────────────────────────────────────
// DELETE /api/admin/reset
// body: { confirm: '초기화' }   ← 클라이언트와 서버 양쪽에서 이중 확인
router.delete('/reset', async (req, res, next) => {
  try {
    if (req.body?.confirm !== '초기화') {
      return res.status(400).json({ error: '확인 문구가 올바르지 않습니다' });
    }
    const result = await service.resetData(req.user.id);   // 팀장 id 전달 → 감사 로그
    res.json(result);
  } catch (e) { next(e); }
});

// ── 초기화 이력 조회 ─────────────────────────────────────
// GET /api/admin/reset/logs
router.get('/reset/logs', async (req, res, next) => {
  try {
    const logs = await service.getResetLogs();
    res.json(logs);
  } catch (e) { next(e); }
});

module.exports = router;
