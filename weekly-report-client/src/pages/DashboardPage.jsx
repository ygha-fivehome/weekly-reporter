import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getTeamReports, getTeamReport } from '../api/reports';
import { getTeamKpi } from '../api/kpi';
import { getResetPreview, resetData, getResetLogs } from '../api/admin';
import { logout as logoutApi } from '../api/auth';

// ── 날짜 유틸 ────────────────────────────────────────────────────
function getISOWeekInfo(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil((((d - jan1) / 86400000) + 1) / 7) };
}

function toYearWeek(date = new Date()) {
  const { year, week } = getISOWeekInfo(date);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

function toKpiQuery(date = new Date()) {
  return { year: String(date.getFullYear()), quarter: `Q${Math.ceil((date.getMonth() + 1) / 3)}` };
}

function isoWeeksInYear(year) {
  return getISOWeekInfo(new Date(year, 11, 28)).week;
}

function prevWeekStr(yw) {
  const [y, w] = yw.split('-W').map(Number);
  if (w > 1) return `${y}-W${String(w - 1).padStart(2, '0')}`;
  const py = y - 1;
  return `${py}-W${String(isoWeeksInYear(py)).padStart(2, '0')}`;
}

function nextWeekStr(yw) {
  const [y, w] = yw.split('-W').map(Number);
  const max = isoWeeksInYear(y);
  if (w < max) return `${y}-W${String(w + 1).padStart(2, '0')}`;
  return `${y + 1}-W01`;
}

function formatWeek(yw) {
  const [year, w] = yw.split('-W');
  return `${year}년 ${w}주차`;
}

// ── 공통 배지 ────────────────────────────────────────────────────
function StatusBadge({ status }) {
  if (status === 'submitted') return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">제출 완료</span>;
  if (status === 'draft')     return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">임시저장</span>;
  return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">미제출</span>;
}

function IssueLevelBadge({ level }) {
  const map = { high: 'bg-red-100 text-red-700', mid: 'bg-amber-100 text-amber-700', low: 'bg-slate-100 text-slate-600' };
  const label = { high: '높음', mid: '보통', low: '낮음' };
  return <span className={`px-1.5 py-0.5 rounded text-xs font-medium shrink-0 ${map[level] ?? map.mid}`}>{label[level] ?? '보통'}</span>;
}

// ── 헤더 ────────────────────────────────────────────────────────
function Header({ user, onLogout }) {
  return (
    <header className="shrink-0 sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="font-semibold text-slate-800 text-sm">{user.name}</span>
        <span className="text-xs text-slate-400 bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">팀장</span>
      </div>
      <button onClick={onLogout} className="text-sm text-slate-400 hover:text-slate-600 transition-colors">
        로그아웃
      </button>
    </header>
  );
}

// ── 탭 바 ────────────────────────────────────────────────────────
const TABS = [
  { id: 'weekly', label: '주간 현황' },
  { id: 'kpi',    label: 'KPI 현황' },
  { id: 'reset',  label: '데이터 초기화' },
];

function TabBar({ active, onChange }) {
  return (
    <div className="shrink-0 flex border-b border-slate-200 bg-white px-4">
      {TABS.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors -mb-px ${
            active === t.id
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          } ${t.id === 'reset' ? 'ml-auto text-red-500 hover:text-red-700 border-transparent' : ''}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ── 토스트 ────────────────────────────────────────────────────────
function Toast({ message, type }) {
  if (!message) return null;
  return (
    <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium ${
      type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'
    }`}>
      {message}
    </div>
  );
}

// ── 팀원 상세 패널 ────────────────────────────────────────────────
function MemberDetailPanel({ member, yearWeek, onClose }) {
  const [detail,  setDetail]  = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!member?.id) { setLoading(false); return; }
    setLoading(true);
    setDetail(null);
    getTeamReport(member.user_id, yearWeek)
      .then(res => setDetail(res.data))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [member, yearWeek]);

  if (!member) return null;

  return (
    <div className="flex flex-col bg-white border-l border-slate-200 overflow-hidden">
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm text-slate-800">{member.name}</span>
          <StatusBadge status={member.status} />
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">×</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading && <p className="text-center text-sm text-slate-400 py-8">불러오는 중...</p>}

        {!loading && !detail && (
          <div className="text-center py-8">
            <p className="text-sm text-slate-400">
              {member.status ? '불러올 수 없습니다.' : '이번 주 보고서가 없습니다.'}
            </p>
          </div>
        )}

        {detail && (
          <>
            {detail.memo && (
              <DetailSection label="특이사항 / 메모">
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{detail.memo}</p>
              </DetailSection>
            )}
            {detail.done?.length > 0 && (
              <DetailSection label="한 일">
                <ul className="space-y-1">
                  {detail.done.map(d => (
                    <li key={d.id} className="flex gap-2 text-sm">
                      <span className="flex-1 text-slate-700">{d.task_name}</span>
                      {d.result_or_deadline && <span className="text-slate-400 shrink-0">{d.result_or_deadline}</span>}
                    </li>
                  ))}
                </ul>
              </DetailSection>
            )}
            {detail.plan?.length > 0 && (
              <DetailSection label="다음 주 계획">
                <ul className="space-y-1">
                  {detail.plan.map(p => (
                    <li key={p.id} className="text-sm text-slate-700">{p.task_name}</li>
                  ))}
                </ul>
              </DetailSection>
            )}
            {detail.issues?.length > 0 && (
              <DetailSection label="이슈">
                <ul className="space-y-1.5">
                  {detail.issues.map(i => (
                    <li key={i.id} className="flex gap-2 items-start text-sm">
                      <IssueLevelBadge level={i.level} />
                      <span className="text-slate-700">{i.content}</span>
                    </li>
                  ))}
                </ul>
              </DetailSection>
            )}
            {detail.kpi_actuals?.length > 0 && (
              <DetailSection label="KPI 실적">
                <ul className="space-y-2">
                  {detail.kpi_actuals.map(a => {
                    const pct = Math.min(Math.round(parseFloat(a.achieved) / parseFloat(a.target) * 100), 100);
                    return (
                      <li key={a.id}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-slate-700">{a.name}</span>
                          <span className="text-slate-500">{parseFloat(a.achieved)} / {parseFloat(a.target)} {a.unit} <span className="font-medium text-blue-600">{pct}%</span></span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </DetailSection>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function DetailSection({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{label}</p>
      {children}
    </div>
  );
}

// ── 주간 현황 탭 ─────────────────────────────────────────────────
function WeeklyTab({ yearWeek, onPrevWeek, onNextWeek, canGoNext }) {
  const [members,        setMembers]        = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [selectedMember, setSelectedMember] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setSelectedMember(null);
    try {
      const res = await getTeamReports({ year_week: yearWeek });
      setMembers(res.data);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, [yearWeek]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const submitted  = members.filter(m => m.status === 'submitted').length;
  const total      = members.length;
  const submitRate = total ? Math.round(submitted / total * 100) : 0;

  // team/all API는 issue 내용이 아닌 카운트만 반환하므로 멤버 단위로 요약
  const issues = members.filter(m => m.status === 'submitted' && Number(m.issue_count) > 0);

  return (
    <div className="flex-1 flex overflow-hidden min-h-0">
      {/* 목록 영역 */}
      <div className={`flex flex-col overflow-y-auto ${selectedMember ? 'w-[55%]' : 'w-full'} transition-all`}>
        <div className="p-4 space-y-4 pb-8">
          {/* 주차 네비게이션 */}
          <div className="flex items-center gap-3">
            <button
              onClick={onPrevWeek}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >◀</button>
            <div className="flex-1 text-center">
              <p className="font-semibold text-slate-800">{formatWeek(yearWeek)}</p>
              <p className="text-xs text-slate-400">{yearWeek}</p>
            </div>
            <button
              onClick={onNextWeek}
              disabled={!canGoNext}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >▶</button>
          </div>

          {/* 제출 현황 요약 */}
          {!loading && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: '제출률', value: `${submitRate}%`, sub: `${submitted} / ${total}명` },
                { label: '제출 완료', value: `${submitted}명`, sub: '' },
                { label: '미제출', value: `${total - submitted}명`, sub: '' },
              ].map(({ label, value, sub }) => (
                <div key={label} className="bg-white rounded-xl border border-slate-200 p-3 text-center">
                  <p className="text-xs text-slate-400 mb-1">{label}</p>
                  <p className="text-lg font-bold text-slate-800">{value}</p>
                  {sub && <p className="text-xs text-slate-400">{sub}</p>}
                </div>
              ))}
            </div>
          )}

          {/* 팀원 카드 */}
          {loading ? (
            <p className="text-center text-sm text-slate-400 py-8">불러오는 중...</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {members.map(m => (
                <button
                  key={m.user_id}
                  onClick={() => setSelectedMember(prev => prev?.user_id === m.user_id ? null : m)}
                  className={`text-left rounded-xl border px-4 py-3 transition-colors ${
                    selectedMember?.user_id === m.user_id
                      ? 'border-blue-400 bg-blue-50'
                      : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-semibold text-sm text-slate-800">{m.name}</p>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="flex gap-2 text-xs text-slate-500">
                    <span>완료 {m.done_count}건</span>
                    {Number(m.issue_count) > 0 && (
                      <span className={Number(m.high_issue_count) > 0 ? 'text-red-500 font-medium' : ''}>
                        이슈 {m.issue_count}건
                      </span>
                    )}
                  </div>
                  {m.submitted_at && (
                    <p className="text-xs text-slate-300 mt-1">
                      {new Date(m.submitted_at).toLocaleDateString('ko-KR')} 제출
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* 이슈 있는 팀원 요약 */}
          {!loading && issues.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">이슈 보고된 팀원</p>
              <div className="space-y-2">
                {issues.map((m, i) => (
                  <div key={i} className="flex items-center gap-3 bg-white rounded-xl border border-slate-200 px-3 py-2.5">
                    <span className="text-sm font-medium text-slate-700">{m.name}</span>
                    {Number(m.high_issue_count) > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">높음 {m.high_issue_count}건</span>
                    )}
                    <span className="text-xs text-slate-400">총 {m.issue_count}건</span>
                    <span className="ml-auto text-xs text-blue-500">카드 클릭 시 상세 확인 →</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 팀원 상세 패널 */}
      {selectedMember && (
        <div className="flex-1 min-w-0 overflow-hidden">
          <MemberDetailPanel
            member={selectedMember}
            yearWeek={yearWeek}
            onClose={() => setSelectedMember(null)}
          />
        </div>
      )}
    </div>
  );
}

// ── KPI 현황 탭 ─────────────────────────────────────────────────
function KpiTab() {
  const initQuery = toKpiQuery();
  const [year,    setYear]    = useState(initQuery.year);
  const [quarter, setQuarter] = useState(initQuery.quarter);
  const [kpiData, setKpiData] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getTeamKpi({ year, quarter });
      setKpiData(res.data);
    } catch {
      setKpiData([]);
    } finally {
      setLoading(false);
    }
  }, [year, quarter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  const currentYear = new Date().getFullYear();
  const years = [String(currentYear - 1), String(currentYear)];

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-8">
      {/* 분기 선택 */}
      <div className="flex items-center gap-2">
        <select
          value={year}
          onChange={e => setYear(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          {years.map(y => <option key={y} value={y}>{y}년</option>)}
        </select>
        <div className="flex gap-1.5">
          {quarters.map(q => (
            <button
              key={q}
              onClick={() => setQuarter(q)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                quarter === q ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="text-center text-sm text-slate-400 py-8">불러오는 중...</p>}

      {!loading && kpiData.length === 0 && (
        <p className="text-center text-sm text-slate-400 py-8">해당 분기 KPI 데이터가 없습니다.</p>
      )}

      {!loading && kpiData.map(member => (
        <div key={member.user_id} className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="font-semibold text-sm text-slate-800 mb-3">{member.name}</p>
          {member.kpi?.length === 0 ? (
            <p className="text-xs text-slate-400">KPI 목표 없음</p>
          ) : (
            <ul className="space-y-3">
              {member.kpi.map(k => {
                const pct = Math.min(k.rate ?? 0, 100);
                const achieved = parseFloat(k.latest_achieved ?? 0);
                const target   = parseFloat(k.target);
                return (
                  <li key={k.kpi_goal_id}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-700">{k.name}</span>
                      <span className="text-slate-500">
                        {achieved} / {target} {k.unit}
                        <span className={`ml-1.5 font-semibold ${pct >= 100 ? 'text-green-600' : pct >= 70 ? 'text-blue-600' : 'text-amber-500'}`}>
                          {pct}%
                        </span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-400' : pct >= 70 ? 'bg-blue-400' : 'bg-amber-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

// ── 데이터 초기화 탭 ──────────────────────────────────────────────
function ResetTab({ onToast }) {
  const [preview,  setPreview]  = useState(null);
  const [logs,     setLogs]     = useState([]);
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(true);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    Promise.allSettled([getResetPreview(), getResetLogs()]).then(([prevRes, logsRes]) => {
      if (prevRes.status === 'fulfilled') setPreview(prevRes.value.data);
      if (logsRes.status  === 'fulfilled') setLogs(logsRes.value.data);
      setLoading(false);
    });
  }, []);

  const handleReset = async () => {
    if (confirm !== '초기화') return;
    if (!window.confirm('정말로 모든 보고서 데이터를 초기화합니다. 되돌릴 수 없습니다. 계속하시겠습니까?')) return;
    setResetting(true);
    try {
      await resetData();
      onToast('데이터 초기화가 완료되었습니다.', 'success');
      setConfirm('');
      // 미리보기 갱신
      const res = await getResetPreview();
      setPreview(res.data);
      const logsRes = await getResetLogs();
      setLogs(logsRes.data);
    } catch (e) {
      onToast(e.response?.data?.error ?? '초기화에 실패했습니다.', 'error');
    } finally {
      setResetting(false);
    }
  };

  if (loading) return <p className="text-center text-sm text-slate-400 py-8">불러오는 중...</p>;

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 max-w-xl mx-auto pb-8">
      {/* 경고 배너 */}
      <div className="bg-red-50 border border-red-200 rounded-xl p-4">
        <p className="text-sm font-semibold text-red-700 mb-1">⚠️ 데이터 초기화</p>
        <p className="text-xs text-red-600">시범 운영 데이터를 삭제하고 실제 운영을 시작합니다. 이 작업은 되돌릴 수 없습니다.</p>
      </div>

      {/* 삭제 예상 건수 */}
      {preview && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">삭제 대상</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(preview.to_delete).map(([key, val]) => (
              <div key={key} className="flex justify-between text-sm">
                <span className="text-slate-600">{key}</span>
                <span className="font-medium text-red-600">{val}건</span>
              </div>
            ))}
          </div>
          <hr className="my-3 border-slate-100" />
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">유지 대상</p>
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">팀원 계정</span>
            <span className="font-medium text-green-600">{preview.to_keep.member_accounts}명</span>
          </div>
        </div>
      )}

      {/* 확인 입력 */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <p className="text-sm text-slate-700">
          초기화를 실행하려면 아래에 <span className="font-bold text-red-600">초기화</span>를 입력하세요.
        </p>
        <input
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          placeholder="초기화"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-400"
        />
        <button
          onClick={handleReset}
          disabled={confirm !== '초기화' || resetting}
          className="w-full py-3 rounded-xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {resetting ? '초기화 중...' : '데이터 초기화 실행'}
        </button>
      </div>

      {/* 초기화 이력 */}
      {logs.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">초기화 이력</p>
          <ul className="space-y-2">
            {logs.map((log, i) => (
              <li key={i} className="flex justify-between text-xs text-slate-600">
                <span>{new Date(log.executed_at).toLocaleString('ko-KR')}</span>
                <span className="text-slate-400">보고서 {log.deleted_reports ?? 0}건 삭제</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const [tab,     setTab]     = useState('weekly');
  const [yearWeek, setYearWeek] = useState(toYearWeek());
  const [toast,   setToast]   = useState({ message: '', type: 'success' });

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ message: msg, type });
    setTimeout(() => setToast({ message: '', type: 'success' }), 3000);
  }, []);

  const handleLogout = async () => {
    try { await logoutApi(); } catch { /* ignore */ }
    signOut();
    navigate('/login', { replace: true });
  };

  const currentWeek = toYearWeek();

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <Header user={user} onLogout={handleLogout} />
      <TabBar active={tab} onChange={setTab} />
      <Toast message={toast.message} type={toast.type} />

      {tab === 'weekly' && (
        <WeeklyTab
          yearWeek={yearWeek}
          onPrevWeek={() => setYearWeek(prevWeekStr)}
          onNextWeek={() => setYearWeek(nextWeekStr)}
          canGoNext={yearWeek < currentWeek}
        />
      )}
      {tab === 'kpi'   && <KpiTab />}
      {tab === 'reset' && <ResetTab onToast={showToast} />}
    </div>
  );
}
