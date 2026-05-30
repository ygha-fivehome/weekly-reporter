const router  = require('express').Router();
const service = require('../services/reportService');
const { requireRole } = require('../middleware/auth');

// ── 팀원: 내 보고서 목록 조회 ─────────────────────────────
// GET /api/reports?year=2025&quarter=Q2
router.get('/', async (req, res, next) => {
  try {
    const { year, quarter } = req.query;
    const rows = await service.listByUser(req.user.id, { year, quarter });
    res.json(rows);
  } catch (e) { next(e); }
});

// ── 팀원: 특정 주차 보고서 조회 ──────────────────────────
// GET /api/reports/:yearWeek  (e.g. 2025-W22)
router.get('/:yearWeek', async (req, res, next) => {
  try {
    const report = await service.getByWeek(req.user.id, req.params.yearWeek);
    if (!report) return res.status(404).json({ error: '보고서 없음' });
    res.json(report);
  } catch (e) { next(e); }
});

// ── 팀원: 보고서 저장 (임시저장 / 제출) ──────────────────
// POST /api/reports
// body: { year_week, quarter, status, memo, done[], plan[], issues[], kpi_actuals[] }
router.post('/', async (req, res, next) => {
  try {
    const report = await service.upsert(req.user.id, req.body);
    res.status(201).json(report);
  } catch (e) { next(e); }
});

// ── 팀원: 보고서 수정 ────────────────────────────────────
// PATCH /api/reports/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const report = await service.update(req.params.id, req.user.id, req.body);
    res.json(report);
  } catch (e) { next(e); }
});

// ── 팀장 전용: 팀 전체 보고서 목록 ──────────────────────
// GET /api/reports/team/all?year_week=2025-W22
router.get('/team/all', requireRole('manager'), async (req, res, next) => {
  try {
    const { year_week, quarter } = req.query;
    const rows = await service.listTeam({ year_week, quarter });
    res.json(rows);
  } catch (e) { next(e); }
});

// ── 팀장 전용: 특정 팀원 보고서 상세 ────────────────────
// GET /api/reports/team/:userId/:yearWeek
router.get('/team/:userId/:yearWeek', requireRole('manager'), async (req, res, next) => {
  try {
    const report = await service.getByWeek(req.params.userId, req.params.yearWeek);
    if (!report) return res.status(404).json({ error: '보고서 없음' });
    res.json(report);
  } catch (e) { next(e); }
});

module.exports = router;
