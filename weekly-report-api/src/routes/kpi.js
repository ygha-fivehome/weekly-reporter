const router  = require('express').Router();
const service = require('../services/kpiService');
const { requireRole } = require('../middleware/auth');

// ── 팀원: 내 분기 KPI 목표 조회 ──────────────────────────
// GET /api/kpi/goals?year=2025&quarter=Q2
router.get('/goals', async (req, res, next) => {
  try {
    const { year, quarter } = req.query;
    const goals = await service.getGoals(req.user.id, year, quarter);
    res.json(goals);
  } catch (e) { next(e); }
});

// ── 팀원: 분기 KPI 목표 저장 (전체 교체) ─────────────────
// PUT /api/kpi/goals
// body: { year, quarter, goals: [{ name, target, unit, sort_order }] }
router.put('/goals', async (req, res, next) => {
  try {
    const goals = await service.upsertGoals(req.user.id, req.body);
    res.json(goals);
  } catch (e) { next(e); }
});

// ── 팀원: 주차별 KPI 실적 조회 ───────────────────────────
// GET /api/kpi/actuals?year=2025&quarter=Q2
router.get('/actuals', async (req, res, next) => {
  try {
    const { year, quarter } = req.query;
    const actuals = await service.getActuals(req.user.id, year, quarter);
    res.json(actuals);
  } catch (e) { next(e); }
});

// ── 팀원: 주차 실적 저장 (보고서 제출 시 함께 호출) ──────
// POST /api/kpi/actuals
// body: { report_id, actuals: [{ kpi_goal_id, achieved }] }
router.post('/actuals', async (req, res, next) => {
  try {
    const actuals = await service.saveActuals(req.user.id, req.body);
    res.status(201).json(actuals);
  } catch (e) { next(e); }
});

// ── 팀장 전용: 팀 전체 분기 KPI 현황 ─────────────────────
// GET /api/kpi/team?year=2025&quarter=Q2
router.get('/team', requireRole('manager'), async (req, res, next) => {
  try {
    const { year, quarter } = req.query;
    const summary = await service.getTeamKpi(year, quarter);
    res.json(summary);
  } catch (e) { next(e); }
});

module.exports = router;
