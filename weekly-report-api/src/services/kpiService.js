const db = require('../db');

// 팀원 분기 KPI 목표 조회
async function getGoals(userId, year, quarter) {
  const { rows } = await db.query(
    `SELECT * FROM kpi_goals WHERE user_id=$1 AND year=$2 AND quarter=$3 ORDER BY sort_order`,
    [userId, year, quarter]
  );
  return rows;
}

// 분기 KPI 목표 전체 교체 upsert
async function upsertGoals(userId, { year, quarter, goals = [] }) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    // 기존 삭제 후 재삽입 (실적은 goal에 cascade 되지 않도록 기존 goal ID 유지)
    await client.query(
      `DELETE FROM kpi_goals WHERE user_id=$1 AND year=$2 AND quarter=$3`,
      [userId, year, quarter]
    );
    const inserted = [];
    for (let i = 0; i < goals.length; i++) {
      const { rows: [g] } = await client.query(
        `INSERT INTO kpi_goals(user_id,year,quarter,name,target,unit,sort_order)
         VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [userId, year, quarter, goals[i].name, goals[i].target, goals[i].unit, i]
      );
      inserted.push(g);
    }
    await client.query('COMMIT');
    return inserted;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// 팀원 분기 전체 KPI 실적 (주차별 누적)
async function getActuals(userId, year, quarter) {
  const { rows } = await db.query(`
    SELECT ka.id, ka.achieved, ka.recorded_at,
           kg.id AS kpi_goal_id, kg.name, kg.target, kg.unit,
           r.year_week
    FROM kpi_actuals ka
    JOIN kpi_goals kg ON kg.id = ka.kpi_goal_id
    JOIN reports   r  ON r.id  = ka.report_id
    WHERE kg.user_id=$1 AND kg.year=$2 AND kg.quarter=$3
    ORDER BY r.year_week, kg.sort_order`,
    [userId, year, quarter]
  );
  return rows;
}

// 주간 보고서 제출 시 실적 저장
async function saveActuals(userId, { report_id, actuals = [] }) {
  const saved = [];
  for (const a of actuals) {
    const { rows: [row] } = await db.query(`
      INSERT INTO kpi_actuals(kpi_goal_id, report_id, achieved)
      VALUES($1,$2,$3)
      ON CONFLICT(kpi_goal_id,report_id) DO UPDATE SET achieved=$3, recorded_at=NOW()
      RETURNING *`,
      [a.kpi_goal_id, report_id, a.achieved]
    );
    saved.push(row);
  }
  return saved;
}

// 팀장: 팀 전체 분기 KPI 현황
async function getTeamKpi(year, quarter) {
  // 팀원별 목표 + 최신 실적 집계
  const { rows } = await db.query(`
    SELECT
      u.id AS user_id, u.name,
      kg.id AS kpi_goal_id, kg.name AS kpi_name, kg.target, kg.unit,
      COALESCE(
        (SELECT ka.achieved FROM kpi_actuals ka
         JOIN reports r ON r.id = ka.report_id
         WHERE ka.kpi_goal_id = kg.id
         ORDER BY r.year_week DESC LIMIT 1), 0
      ) AS latest_achieved
    FROM users u
    JOIN kpi_goals kg ON kg.user_id = u.id
    WHERE u.role = 'member' AND kg.year=$1 AND kg.quarter=$2
    ORDER BY u.name, kg.sort_order`,
    [year, quarter]
  );

  // 사용자별로 그룹핑
  const byUser = {};
  for (const row of rows) {
    if (!byUser[row.user_id]) {
      byUser[row.user_id] = { user_id: row.user_id, name: row.name, kpi: [] };
    }
    const rate = row.target > 0
      ? Math.min(Math.round((row.latest_achieved / row.target) * 100), 100)
      : 0;
    byUser[row.user_id].kpi.push({
      kpi_goal_id:     row.kpi_goal_id,
      name:            row.kpi_name,
      target:          row.target,
      unit:            row.unit,
      latest_achieved: row.latest_achieved,
      rate,
    });
  }
  return Object.values(byUser);
}

module.exports = { getGoals, upsertGoals, getActuals, saveActuals, getTeamKpi };
