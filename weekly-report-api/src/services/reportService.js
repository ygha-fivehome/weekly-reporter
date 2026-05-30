const db = require('../db');

// 사용자별 보고서 목록 (히스토리용)
async function listByUser(userId, { year, quarter } = {}) {
  let q = `
    SELECT r.id, r.year_week, r.quarter, r.status, r.submitted_at,
           COUNT(DISTINCT CASE WHEN t.type='done' THEN t.id END) AS done_count,
           COUNT(DISTINCT CASE WHEN t.type='plan' THEN t.id END) AS plan_count,
           COUNT(DISTINCT i.id) AS issue_count
    FROM reports r
    LEFT JOIN report_tasks  t ON t.report_id = r.id
    LEFT JOIN report_issues i ON i.report_id = r.id
    WHERE r.user_id = $1`;
  const params = [userId];
  if (year)    { params.push(year);    q += ` AND r.year_week LIKE $${params.length} || '-%'`; }
  if (quarter) { params.push(quarter); q += ` AND r.quarter = $${params.length}`; }
  q += ` GROUP BY r.id ORDER BY r.year_week DESC`;
  const { rows } = await db.query(q, params);
  return rows;
}

// 특정 주차 보고서 전체 상세 조회
async function getByWeek(userId, yearWeek) {
  const { rows: [report] } = await db.query(
    `SELECT * FROM reports WHERE user_id=$1 AND year_week=$2`, [userId, yearWeek]
  );
  if (!report) return null;

  const [{ rows: tasks }, { rows: issues }, { rows: actuals }] = await Promise.all([
    db.query(`SELECT * FROM report_tasks  WHERE report_id=$1 ORDER BY sort_order`, [report.id]),
    db.query(`SELECT * FROM report_issues WHERE report_id=$1 ORDER BY sort_order`, [report.id]),
    db.query(`
      SELECT ka.*, kg.name, kg.target, kg.unit
      FROM kpi_actuals ka
      JOIN kpi_goals kg ON kg.id = ka.kpi_goal_id
      WHERE ka.report_id=$1`, [report.id]),
  ]);

  return {
    ...report,
    done:    tasks.filter(t => t.type === 'done'),
    plan:    tasks.filter(t => t.type === 'plan'),
    issues,
    kpi_actuals: actuals,
  };
}

// 보고서 생성 또는 업데이트 (upsert)
async function upsert(userId, body) {
  const { year_week, quarter, status, memo, done = [], plan = [], issues = [], kpi_actuals = [] } = body;

  // 트랜잭션으로 묶어서 원자적 처리
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // 보고서 upsert
    const { rows: [report] } = await client.query(`
      INSERT INTO reports (user_id, year_week, quarter, status, memo, submitted_at)
      VALUES ($1,$2,$3,$4,$5, $6)
      ON CONFLICT (user_id, year_week)
      DO UPDATE SET status=$4, memo=$5, submitted_at=$6, updated_at=NOW()
      RETURNING *`,
      [userId, year_week, quarter, status, memo,
       status === 'submitted' ? new Date() : null]
    );

    // 기존 업무/이슈 삭제 후 재삽입
    await client.query(`DELETE FROM report_tasks  WHERE report_id=$1`, [report.id]);
    await client.query(`DELETE FROM report_issues WHERE report_id=$1`, [report.id]);

    for (let i = 0; i < done.length; i++) {
      await client.query(
        `INSERT INTO report_tasks(report_id,type,task_name,result_or_deadline,sort_order) VALUES($1,'done',$2,$3,$4)`,
        [report.id, done[i].task, done[i].result, i]
      );
    }
    for (let i = 0; i < plan.length; i++) {
      await client.query(
        `INSERT INTO report_tasks(report_id,type,task_name,result_or_deadline,sort_order) VALUES($1,'plan',$2,$3,$4)`,
        [report.id, plan[i].task, plan[i].deadline, i]
      );
    }
    for (let i = 0; i < issues.length; i++) {
      await client.query(
        `INSERT INTO report_issues(report_id,level,content,sort_order) VALUES($1,$2,$3,$4)`,
        [report.id, issues[i].level, issues[i].content, i]
      );
    }

    // KPI 실적 upsert
    for (const actual of kpi_actuals) {
      await client.query(`
        INSERT INTO kpi_actuals(kpi_goal_id,report_id,achieved)
        VALUES($1,$2,$3)
        ON CONFLICT(kpi_goal_id,report_id) DO UPDATE SET achieved=$3, recorded_at=NOW()`,
        [actual.kpi_goal_id, report.id, actual.achieved]
      );
    }

    await client.query('COMMIT');
    return getByWeek(userId, year_week);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// 팀장: 특정 주차 전체 팀원 보고서 목록
async function listTeam({ year_week, quarter }) {
  let q = `
    SELECT u.id AS user_id, u.name, u.role AS member_role,
           r.id, r.year_week, r.status, r.submitted_at,
           COUNT(DISTINCT CASE WHEN t.type='done' THEN t.id END) AS done_count,
           COUNT(DISTINCT i.id) AS issue_count,
           COUNT(DISTINCT CASE WHEN i.level='high' THEN i.id END) AS high_issue_count
    FROM users u
    LEFT JOIN reports r ON r.user_id = u.id`;
  const params = [];
  const conditions = [`u.role = 'member'`];
  if (year_week) { params.push(year_week); conditions.push(`r.year_week = $${params.length}`); }
  if (quarter)   { params.push(quarter);   conditions.push(`r.quarter = $${params.length}`); }
  q += ` LEFT JOIN report_tasks t ON t.report_id = r.id LEFT JOIN report_issues i ON i.report_id = r.id`;
  q += ` WHERE ` + conditions.join(' AND ');
  q += ` GROUP BY u.id, r.id ORDER BY u.name`;
  const { rows } = await db.query(q, params);
  return rows;
}

async function update(reportId, userId, body) {
  const { status, memo } = body;
  const { rows: [report] } = await db.query(`
    UPDATE reports SET status=$1, memo=$2, updated_at=NOW(),
      submitted_at = CASE WHEN $5='submitted' THEN NOW() ELSE submitted_at END
    WHERE id=$3 AND user_id=$4 RETURNING *`,
    [status, memo, reportId, userId, status]
  );
  return report;
}

module.exports = { listByUser, getByWeek, upsert, listTeam, update };
