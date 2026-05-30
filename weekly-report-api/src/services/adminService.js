const db = require('../db');

// 초기화 전 삭제될 건수 미리 확인
async function getResetPreview() {
  const [reports, goals, actuals, tasks, issues, users] = await Promise.all([
    db.query(`SELECT COUNT(*) FROM reports`),
    db.query(`SELECT COUNT(*) FROM kpi_goals`),
    db.query(`SELECT COUNT(*) FROM kpi_actuals`),
    db.query(`SELECT COUNT(*) FROM report_tasks`),
    db.query(`SELECT COUNT(*) FROM report_issues`),
    db.query(`SELECT COUNT(*) FROM users WHERE role = 'member'`),
  ]);

  return {
    to_delete: {
      reports:       parseInt(reports.rows[0].count),
      report_tasks:  parseInt(tasks.rows[0].count),
      report_issues: parseInt(issues.rows[0].count),
      kpi_goals:     parseInt(goals.rows[0].count),
      kpi_actuals:   parseInt(actuals.rows[0].count),
    },
    to_keep: {
      member_accounts: parseInt(users.rows[0].count),
    },
  };
}

// 실제 초기화 — 단일 트랜잭션으로 원자 처리
// executedBy: 실행한 팀장의 user id (JWT에서 추출)
async function resetData(executedBy) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // 삭제 전 건수 스냅샷 (같은 클라이언트에 동시 쿼리 금지 — 순차 실행)
    const r = await client.query(`SELECT COUNT(*) FROM reports`);
    const g = await client.query(`SELECT COUNT(*) FROM kpi_goals`);
    const a = await client.query(`SELECT COUNT(*) FROM kpi_actuals`);
    const t = await client.query(`SELECT COUNT(*) FROM report_tasks`);
    const i = await client.query(`SELECT COUNT(*) FROM report_issues`);

    // 외래키 순서에 맞게 자식 테이블부터 삭제
    // kpi_actuals → report_tasks / report_issues → reports → kpi_goals
    await client.query(`DELETE FROM kpi_actuals`);
    await client.query(`DELETE FROM report_tasks`);
    await client.query(`DELETE FROM report_issues`);
    await client.query(`DELETE FROM reports`);
    await client.query(`DELETE FROM kpi_goals`);

    // 유지되는 팀원 수
    const { rows: [{ count: keptUsers }] } = await client.query(
      `SELECT COUNT(*) FROM users WHERE role = 'member'`
    );

    const counts = {
      reports:       parseInt(r.rows[0].count),
      report_tasks:  parseInt(t.rows[0].count),
      report_issues: parseInt(i.rows[0].count),
      kpi_goals:     parseInt(g.rows[0].count),
      kpi_actuals:   parseInt(a.rows[0].count),
      kept_users:    parseInt(keptUsers),
    };

    // 감사 로그 기록
    await client.query(
      `INSERT INTO reset_logs
        (executed_by, deleted_reports, deleted_tasks, deleted_issues,
         deleted_goals, deleted_actuals, kept_users)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [executedBy, counts.reports, counts.report_tasks, counts.report_issues,
       counts.kpi_goals, counts.kpi_actuals, counts.kept_users]
    );

    await client.query('COMMIT');

    return {
      success:    true,
      deleted:    {
        reports:       counts.reports,
        report_tasks:  counts.report_tasks,
        report_issues: counts.report_issues,
        kpi_goals:     counts.kpi_goals,
        kpi_actuals:   counts.kpi_actuals,
      },
      kept:       { member_accounts: counts.kept_users },
      reset_at:   new Date().toISOString(),
    };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// 초기화 이력 조회 (팀장만 조회 가능)
async function getResetLogs() {
  const { rows } = await db.query(`
    SELECT rl.*, u.name AS executed_by_name
    FROM reset_logs rl
    JOIN users u ON u.id = rl.executed_by
    ORDER BY rl.executed_at DESC
    LIMIT 20
  `);
  return rows;
}

module.exports = { getResetPreview, resetData, getResetLogs };
