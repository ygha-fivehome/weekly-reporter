import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getReports, getReport } from '../api/reports';
import { logout as logoutApi } from '../api/auth';

// ── 헬퍼 ──────────────────────────────────────────────────────────
function formatWeek(yearWeek) {
  const [year, w] = yearWeek.split('-W');
  return `${year}년 ${w}주차`;
}

function StatusBadge({ status }) {
  return status === 'submitted'
    ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">제출 완료</span>
    : <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">임시저장</span>;
}

function IssueLevelBadge({ level }) {
  const map = {
    high: ['bg-red-100 text-red-700', '높음'],
    mid:  ['bg-amber-100 text-amber-700', '보통'],
    low:  ['bg-slate-100 text-slate-600', '낮음'],
  };
  const [cls, label] = map[level] ?? map.low;
  return <span className={`px-1.5 py-0.5 rounded text-xs font-medium shrink-0 ${cls}`}>{label}</span>;
}

// ── 통계 요약 바 ──────────────────────────────────────────────────
function StatsBar({ reports }) {
  const total       = reports.length;
  const submitted   = reports.filter(r => r.status === 'submitted').length;
  const totalDone   = reports.reduce((s, r) => s + Number(r.done_count), 0);
  const totalIssues = reports.reduce((s, r) => s + Number(r.issue_count), 0);

  return (
    <div className="grid grid-cols-3 gap-3 mb-4">
      {[
        { label: '제출률', value: total ? `${Math.round(submitted / total * 100)}%` : '0%', sub: `${submitted} / ${total}주` },
        { label: '완료 업무', value: `${totalDone}건`, sub: '누적' },
        { label: '누적 이슈', value: `${totalIssues}건`, sub: '누적' },
      ].map(({ label, value, sub }) => (
        <div key={label} className="bg-white rounded-xl border border-slate-200 p-3 text-center">
          <p className="text-xs text-slate-400 mb-1">{label}</p>
          <p className="text-lg font-bold text-slate-800">{value}</p>
          <p className="text-xs text-slate-400">{sub}</p>
        </div>
      ))}
    </div>
  );
}

// ── 보고서 목록 카드 ───────────────────────────────────────────────
function ReportCard({ report, selected, onClick }) {
  const isSelected = selected?.id === report.id;
  return (
    <button
      onClick={() => onClick(report)}
      className={`w-full text-left rounded-xl border px-4 py-3 transition-colors ${
        isSelected
          ? 'border-blue-400 bg-blue-50'
          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <p className="font-semibold text-sm text-slate-800">{formatWeek(report.year_week)}</p>
        <StatusBadge status={report.status} />
      </div>
      <p className="text-xs text-slate-400 mb-2">{report.quarter}</p>
      <div className="flex gap-3 text-xs text-slate-500">
        <span>완료 {report.done_count}건</span>
        <span>계획 {report.plan_count}건</span>
        <span>이슈 {report.issue_count}건</span>
      </div>
    </button>
  );
}

// ── 섹션 래퍼 ─────────────────────────────────────────────────────
function Section({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{label}</p>
      {children}
    </div>
  );
}

// ── 상세 패널 ─────────────────────────────────────────────────────
function DetailPanel({ yearWeek, onClose }) {
  const [detail,  setDetail]  = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setDetail(null);
    getReport(yearWeek)
      .then(res => setDetail(res.data))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [yearWeek]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <p className="font-semibold text-sm text-slate-800">{formatWeek(yearWeek)} 상세</p>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 text-lg leading-none"
        >×</button>
      </div>

      {loading && (
        <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
      )}
      {!loading && !detail && (
        <div className="py-12 text-center text-sm text-slate-400">불러올 수 없습니다.</div>
      )}

      {detail && (
        <div className="px-4 py-4 space-y-5 overflow-auto max-h-[calc(100vh-240px)]">
          <div className="flex items-center gap-2">
            <StatusBadge status={detail.status} />
            {detail.submitted_at && (
              <span className="text-xs text-slate-400">
                {new Date(detail.submitted_at).toLocaleDateString('ko-KR')} 제출
              </span>
            )}
          </div>

          {detail.memo && (
            <Section label="특이사항 / 메모">
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{detail.memo}</p>
            </Section>
          )}

          {detail.done?.length > 0 && (
            <Section label="한 일">
              <ul className="space-y-1">
                {detail.done.map(d => (
                  <li key={d.id} className="flex gap-2 text-sm">
                    <span className="text-slate-800 flex-1">{d.task_name}</span>
                    {d.result_or_deadline && (
                      <span className="text-slate-400 shrink-0">{d.result_or_deadline}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {detail.plan?.length > 0 && (
            <Section label="다음 주 계획">
              <ul className="space-y-1">
                {detail.plan.map(p => (
                  <li key={p.id} className="flex gap-2 text-sm">
                    <span className="text-slate-800 flex-1">{p.task_name}</span>
                    {p.result_or_deadline && (
                      <span className="text-slate-400 shrink-0">{p.result_or_deadline}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {detail.issues?.length > 0 && (
            <Section label="이슈 / 블로커">
              <ul className="space-y-1.5">
                {detail.issues.map(i => (
                  <li key={i.id} className="flex gap-2 items-start text-sm">
                    <IssueLevelBadge level={i.level} />
                    <span className="text-slate-700">{i.content}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {detail.kpi_actuals?.length > 0 && (
            <Section label="KPI 실적">
              <ul className="space-y-3">
                {detail.kpi_actuals.map(a => {
                  const achieved = parseFloat(a.achieved);
                  const target   = parseFloat(a.target);
                  const pct      = target > 0 ? Math.min(Math.round(achieved / target * 100), 100) : 0;
                  return (
                    <li key={a.id}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-700">{a.name}</span>
                        <span className="text-slate-500">
                          {achieved} / {target} {a.unit}
                          <span className="ml-1.5 font-medium text-blue-600">{pct}%</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-400 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────────────
export default function ReportHistoryPage() {
  const { user, signOut } = useAuth();
  const [reports,       setReports]       = useState([]);
  const [selected,      setSelected]      = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState('');
  const [statusFilter,  setStatusFilter]  = useState('all');
  const [quarterFilter, setQuarterFilter] = useState('all');
  const [search,        setSearch]        = useState('');

  const handleLogout = async () => {
    await logoutApi().catch(() => {});
    signOut();
    window.location.href = '/login';
  };

  useEffect(() => {
    getReports()
      .then(res => setReports(res.data))
      .catch(() => setError('보고서 목록을 불러올 수 없습니다.'))
      .finally(() => setLoading(false));
  }, []);

  const quarters = useMemo(() => {
    const set = new Set(reports.map(r => r.quarter));
    return Array.from(set).sort().reverse();
  }, [reports]);

  const filtered = useMemo(() => {
    return reports
      .filter(r => statusFilter  === 'all' || r.status  === statusFilter)
      .filter(r => quarterFilter === 'all' || r.quarter === quarterFilter)
      .filter(r => !search.trim() || r.year_week.toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => b.year_week.localeCompare(a.year_week));
  }, [reports, statusFilter, quarterFilter, search]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* 헤더 */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-800 text-sm">{user?.name}</span>
          <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">팀원</span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/report/write" className="text-sm text-slate-500 hover:text-slate-700 transition-colors">
            보고서 작성
          </Link>
          <button
            onClick={handleLogout}
            className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
          >
            로그아웃
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-6">
        <h2 className="text-lg font-bold text-slate-800 mb-4">내 보고서 히스토리</h2>

        {!loading && reports.length > 0 && <StatsBar reports={reports} />}

        {/* 필터 */}
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 mb-4 space-y-3">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="주차 검색 (예: W22)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
          />

          <div className="flex flex-wrap gap-3">
            <div className="flex gap-1.5">
              {[['all', '전체'], ['submitted', '제출 완료'], ['draft', '임시저장']].map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setStatusFilter(v)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    statusFilter === v
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {quarters.length > 0 && (
              <div className="flex gap-1.5 flex-wrap">
                <button
                  onClick={() => setQuarterFilter('all')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    quarterFilter === 'all'
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  전체 분기
                </button>
                {quarters.map(q => (
                  <button
                    key={q}
                    onClick={() => setQuarterFilter(q)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      quarterFilter === q
                        ? 'bg-slate-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 본문 */}
        {loading && (
          <div className="text-center py-16 text-sm text-slate-400">불러오는 중...</div>
        )}
        {error && (
          <div className="text-center py-16 text-sm text-red-500">{error}</div>
        )}

        {!loading && !error && (
          <div className={`grid gap-4 ${selected ? 'md:grid-cols-[1fr_1.4fr]' : ''}`}>
            <div className="space-y-2">
              {filtered.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-400">
                  {reports.length === 0 ? '아직 작성한 보고서가 없습니다.' : '검색 결과가 없습니다.'}
                </div>
              ) : (
                filtered.map(r => (
                  <ReportCard
                    key={r.id}
                    report={r}
                    selected={selected}
                    onClick={r => setSelected(r)}
                  />
                ))
              )}
            </div>

            {selected && (
              <div className="md:sticky md:top-20 self-start">
                <DetailPanel
                  yearWeek={selected.year_week}
                  onClose={() => setSelected(null)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
