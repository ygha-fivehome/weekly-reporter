import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getReport, getReports, saveReport } from '../api/reports';
import { getGoals, saveGoals } from '../api/kpi';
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

function toReportQuarter(date = new Date()) {
  return `${date.getFullYear()}-Q${Math.ceil((date.getMonth() + 1) / 3)}`;
}

function toKpiQuery(date = new Date()) {
  return { year: String(date.getFullYear()), quarter: `Q${Math.ceil((date.getMonth() + 1) / 3)}` };
}

// ── 주차 탐색 유틸 ───────────────────────────────────────────────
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

// ── 빈 항목 팩토리 ──────────────────────────────────────────────
const emptyDone  = () => ({ task: '', result: '' });
const emptyPlan  = () => ({ task: '', deadline: '' });
const emptyIssue = () => ({ level: 'mid', content: '' });
const emptyGoal  = () => ({ name: '', target: '', unit: '' });

// ── 공통 소형 컴포넌트 ───────────────────────────────────────────
function Label({ children }) {
  return <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{children}</p>;
}

function AddBtn({ onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 flex items-center gap-1 text-sm text-blue-500 hover:text-blue-700 transition-colors"
    >
      <span className="text-base font-bold">+</span> {label}
    </button>
  );
}

function RemoveBtn({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 w-6 h-6 flex items-center justify-center rounded text-slate-300 hover:text-red-400 hover:bg-red-50 transition-colors text-lg leading-none"
    >
      ×
    </button>
  );
}

// ── 헤더 ────────────────────────────────────────────────────────
function Header({ user, onLogout }) {
  return (
    <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <span className="font-semibold text-slate-800 text-sm">{user.name}</span>
        <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">팀원</span>
      </div>
      <div className="flex items-center gap-4">
        <Link to="/report/history" className="text-sm text-slate-500 hover:text-slate-700 transition-colors">
          히스토리
        </Link>
        <button
          onClick={onLogout}
          className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
        >
          로그아웃
        </button>
      </div>
    </header>
  );
}

// ── 탭 바 + 레이아웃 토글 ────────────────────────────────────────
const LAYOUT_OPTIONS = [
  { id: 'wide',  label: '넓게' },
  { id: 'equal', label: '균등' },
  { id: 'full',  label: '전체' },
];

function TabBar({ active, onChange, layout, onLayoutChange }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 shrink-0">
      <div className="flex">
        {[{ id: 'report', label: '보고서 작성' }, { id: 'kpi', label: 'KPI 목표 설정' }].map(t => (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors -mb-px ${
              active === t.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {active === 'report' && (
        <div className="flex items-center gap-1">
          {LAYOUT_OPTIONS.map(opt => (
            <button
              key={opt.id}
              onClick={() => onLayoutChange(opt.id)}
              className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                layout === opt.id
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 보고서 작성 탭 ───────────────────────────────────────────────
function ReportTab({
  yearWeek, quarter, report, kpiGoals, onSave, saving,
  memo, setMemo, done, setDone, plan, setPlan,
  issues, setIssues, actuals, setActuals,
}) {
  const updDone  = (i, k, v) => setDone(prev  => prev.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const updPlan  = (i, k, v) => setPlan(prev  => prev.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const updIssue = (i, k, v) => setIssues(prev => prev.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const delDone  = i => setDone(prev  => prev.filter((_, idx) => idx !== i));
  const delPlan  = i => setPlan(prev  => prev.filter((_, idx) => idx !== i));
  const delIssue = i => setIssues(prev => prev.filter((_, idx) => idx !== i));

  const buildPayload = (status) => ({
    year_week: yearWeek,
    quarter,
    status,
    memo,
    done:   done.filter(d => d.task.trim()),
    plan:   plan.filter(p => p.task.trim()),
    issues: issues.filter(i => i.content.trim()),
    kpi_actuals: Object.entries(actuals)
      .filter(([, v]) => v !== '')
      .map(([kpi_goal_id, achieved]) => ({ kpi_goal_id, achieved: parseFloat(achieved) || 0 })),
  });

  const isSubmitted = report?.status === 'submitted';

  return (
    <div className="flex flex-col min-w-0 overflow-y-auto">
      <div className="p-4 space-y-6">

        {/* 주차 + 상태 */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">작성 주차</p>
            <p className="font-semibold text-slate-800">{yearWeek} · {quarter}</p>
          </div>
          {report && (
            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
              isSubmitted ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
            }`}>
              {isSubmitted ? '제출 완료' : '임시저장'}
            </span>
          )}
        </div>

        {/* 메모 */}
        <div>
          <Label>특이사항 / 메모</Label>
          <textarea
            value={memo}
            onChange={e => setMemo(e.target.value)}
            placeholder="이번 주 특이사항을 자유롭게 작성하세요"
            rows={2}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 resize-none"
          />
        </div>

        {/* 한 일 */}
        <div>
          <Label>한 일</Label>
          <div className="space-y-2">
            {done.map((item, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] gap-2">
                  <input
                    value={item.task}
                    onChange={e => updDone(i, 'task', e.target.value)}
                    placeholder="업무 내용"
                    className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                  />
                  <input
                    value={item.result}
                    onChange={e => updDone(i, 'result', e.target.value)}
                    placeholder="결과"
                    className="w-24 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                  />
                </div>
                {done.length > 1 && <RemoveBtn onClick={() => delDone(i)} />}
              </div>
            ))}
          </div>
          <AddBtn onClick={() => setDone(p => [...p, emptyDone()])} label="항목 추가" />
        </div>

        {/* 다음 주 계획 */}
        <div>
          <Label>다음 주 계획</Label>
          <div className="space-y-2">
            {plan.map((item, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto] gap-2">
                  <input
                    value={item.task}
                    onChange={e => updPlan(i, 'task', e.target.value)}
                    placeholder="계획 업무"
                    className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                  />
                  <input
                    type="date"
                    value={item.deadline}
                    onChange={e => updPlan(i, 'deadline', e.target.value)}
                    className="w-36 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                  />
                </div>
                {plan.length > 1 && <RemoveBtn onClick={() => delPlan(i)} />}
              </div>
            ))}
          </div>
          <AddBtn onClick={() => setPlan(p => [...p, emptyPlan()])} label="항목 추가" />
        </div>

        {/* 이슈 */}
        <div>
          <Label>이슈 / 블로커</Label>
          {issues.length === 0 && (
            <p className="text-sm text-slate-400">이슈가 없으면 비워두어도 됩니다.</p>
          )}
          <div className="space-y-2">
            {issues.map((item, i) => (
              <div key={i} className="flex gap-2 items-start">
                <select
                  value={item.level}
                  onChange={e => updIssue(i, 'level', e.target.value)}
                  className="w-20 shrink-0 rounded-lg border border-slate-200 px-2 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                >
                  <option value="low">낮음</option>
                  <option value="mid">보통</option>
                  <option value="high">높음</option>
                </select>
                <input
                  value={item.content}
                  onChange={e => updIssue(i, 'content', e.target.value)}
                  placeholder="이슈 내용"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                />
                <RemoveBtn onClick={() => delIssue(i)} />
              </div>
            ))}
          </div>
          <AddBtn onClick={() => setIssues(p => [...p, emptyIssue()])} label="이슈 추가" />
        </div>

        {/* KPI 실적 */}
        {kpiGoals.length > 0 && (
          <div>
            <Label>KPI 실적</Label>
            <div className="space-y-2">
              {kpiGoals.map(g => (
                <div key={g.id} className="flex items-center gap-3 bg-slate-50 rounded-xl px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-700 truncate">{g.name}</p>
                    <p className="text-xs text-slate-400">목표: {g.target} {g.unit}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min="0"
                      value={actuals[g.id] ?? ''}
                      onChange={e => setActuals(prev => ({ ...prev, [g.id]: e.target.value }))}
                      placeholder="0"
                      className="w-20 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 text-right focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                    />
                    <span className="text-xs text-slate-400 w-8 shrink-0">{g.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {kpiGoals.length === 0 && (
          <div className="text-center py-4 text-sm text-slate-400 bg-slate-50 rounded-xl">
            KPI 목표 설정 탭에서 분기 목표를 먼저 등록하세요.
          </div>
        )}
      </div>

      {/* sticky 액션 버튼 */}
      <div className="sticky bottom-0 bg-white border-t border-slate-200 px-4 py-3 flex gap-3 mt-auto">
        <button
          onClick={() => onSave(buildPayload('draft'))}
          disabled={saving}
          className="flex-1 py-3 rounded-xl border-2 border-blue-300 text-blue-600 font-semibold text-sm hover:bg-blue-50 transition-colors disabled:opacity-40"
        >
          {saving ? '저장 중...' : '임시저장'}
        </button>
        <button
          onClick={() => {
            if (window.confirm('제출하면 팀장에게 공유됩니다. 제출하시겠습니까?')) {
              onSave(buildPayload('submitted'));
            }
          }}
          disabled={saving}
          className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors disabled:opacity-40"
        >
          {saving ? '제출 중...' : '제출'}
        </button>
      </div>
    </div>
  );
}

// ── KPI 목표 설정 탭 ─────────────────────────────────────────────
function KpiTab({ kpiQuery, kpiGoals, onGoalsSaved, saving }) {
  const [goals, setGoals] = useState([emptyGoal()]);

  useEffect(() => {
    setGoals(kpiGoals.length
      ? kpiGoals.map(g => ({ name: g.name, target: String(g.target), unit: g.unit }))
      : [emptyGoal()]
    );
  }, [kpiGoals]);

  const updGoal = (i, k, v) => setGoals(prev => prev.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const delGoal = i => setGoals(prev => prev.filter((_, idx) => idx !== i));

  const handleSave = () => {
    const filtered = goals.filter(g => g.name.trim());
    if (!filtered.length) return;
    onGoalsSaved({
      year:    kpiQuery.year,
      quarter: kpiQuery.quarter,
      goals:   filtered.map(g => ({
        name:   g.name.trim(),
        target: parseFloat(g.target) || 0,
        unit:   g.unit.trim() || '건',
      })),
    });
  };

  return (
    <div className="flex flex-col min-w-0 overflow-y-auto h-full">
      <div className="max-w-2xl mx-auto w-full p-4 space-y-6">
        <div>
          <p className="text-xs text-slate-400">설정 분기</p>
          <p className="font-semibold text-slate-800">{kpiQuery.year}-{kpiQuery.quarter}</p>
        </div>
        <div>
          <Label>KPI 목표 항목</Label>
          <div className="space-y-3">
            {goals.map((g, i) => (
              <div key={i} className="flex gap-2 items-center">
                <input
                  value={g.name}
                  onChange={e => updGoal(i, 'name', e.target.value)}
                  placeholder="KPI 항목명"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                />
                <input
                  type="number"
                  min="0"
                  value={g.target}
                  onChange={e => updGoal(i, 'target', e.target.value)}
                  placeholder="목표"
                  className="w-24 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 text-right"
                />
                <input
                  value={g.unit}
                  onChange={e => updGoal(i, 'unit', e.target.value)}
                  placeholder="단위"
                  className="w-16 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                />
                {goals.length > 1 && <RemoveBtn onClick={() => delGoal(i)} />}
              </div>
            ))}
          </div>
          <AddBtn onClick={() => setGoals(p => [...p, emptyGoal()])} label="항목 추가" />
        </div>
        <p className="text-xs text-slate-400">
          저장하면 해당 분기의 KPI 목표 전체가 교체됩니다.
        </p>
      </div>

      <div className="sticky bottom-0 bg-white border-t border-slate-200 px-4 py-3 max-w-2xl mx-auto w-full mt-auto">
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors disabled:opacity-40"
        >
          {saving ? '저장 중...' : 'KPI 목표 저장'}
        </button>
      </div>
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

// ── 이전 보고서 참고 패널 ─────────────────────────────────────────
const ISSUE_LEVEL_LABEL = { low: '낮음', mid: '보통', high: '높음' };
const ISSUE_LEVEL_CLS   = {
  low:  'bg-slate-100 text-slate-600',
  mid:  'bg-amber-100 text-amber-700',
  high: 'bg-red-100 text-red-700',
};

const TIPS = [
  { icon: '✅', label: '한 일 예시',  lines: ['기능 개발 완료 및 PR 제출', '코드 리뷰 참여 (3건)', '버그 수정 및 핫픽스 배포'] },
  { icon: '📋', label: '계획 예시',   lines: ['다음 스프린트 태스크 착수', '단위 테스트 작성', '기술 문서 업데이트'] },
  { icon: '⚠️', label: '이슈 예시',  lines: ['외부 API 응답 지연 (보통)', '배포 환경 설정 이슈 (높음)', '레거시 의존성 충돌 (낮음)'] },
];

function RefSection({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">{label}</p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function RefItem({ text, sub, onCopy }) {
  return (
    <div className="group flex items-start gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-2 hover:border-blue-200 transition-colors">
      <p className="flex-1 min-w-0 text-xs text-slate-700 break-words">
        {text}
        {sub && <span className="text-slate-400 ml-1">· {sub}</span>}
      </p>
      <button
        onClick={onCopy}
        title="왼쪽 폼에 추가"
        className="shrink-0 px-1.5 py-0.5 rounded text-xs text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors opacity-0 group-hover:opacity-100"
      >
        +추가
      </button>
    </div>
  );
}

function RefIssueItem({ level, text, onCopy }) {
  return (
    <div className="group flex items-start gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-2 hover:border-blue-200 transition-colors">
      <span className={`shrink-0 px-1.5 py-0.5 rounded text-xs font-medium ${ISSUE_LEVEL_CLS[level] ?? ISSUE_LEVEL_CLS.mid}`}>
        {ISSUE_LEVEL_LABEL[level] ?? '보통'}
      </span>
      <p className="flex-1 min-w-0 text-xs text-slate-700 break-words">{text}</p>
      <button
        onClick={onCopy}
        title="왼쪽 폼에 추가"
        className="shrink-0 px-1.5 py-0.5 rounded text-xs text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors opacity-0 group-hover:opacity-100"
      >
        +추가
      </button>
    </div>
  );
}

function RefPanel({ currentYearWeek, histories, onAppendDone, onAppendPlan, onAppendIssue }) {
  const maxWeek = prevWeekStr(currentYearWeek);
  const [refWeek,   setRefWeek]   = useState(maxWeek);
  const [refReport, setRefReport] = useState(null);
  // 'loading' | 'found' | 'notfound' | 'error'
  const [status, setStatus] = useState('loading');

  // 드롭다운: 과거 12주 + 이력 보고서 주차, 중복 제거, 역순
  const weekOptions = useMemo(() => {
    const set = new Set(histories.map(h => h.year_week));
    // 현재 주차 - 1부터 12주 이전까지 생성
    let w = maxWeek;
    for (let i = 0; i < 12; i++) {
      set.add(w);
      w = prevWeekStr(w);
    }
    return Array.from(set).sort().reverse();
  }, [histories, maxWeek]);

  const histSet = useMemo(() => new Set(histories.map(h => h.year_week)), [histories]);

  // 탐색 범위
  const minWeek = weekOptions.at(-1) ?? maxWeek;
  const canGoPrev = refWeek > minWeek;
  const canGoNext = refWeek < maxWeek;

  useEffect(() => {
    setStatus('loading');
    setRefReport(null);
    getReport(refWeek)
      .then(res => { setRefReport(res.data); setStatus('found'); })
      .catch(e  => { setStatus(e.response?.status === 404 ? 'notfound' : 'error'); });
  }, [refWeek]);

  const goToLatest = () => {
    if (!histories.length) return;
    const latest = [...histories].sort((a, b) => b.year_week.localeCompare(a.year_week))[0];
    setRefWeek(latest.year_week);
  };

  return (
    <div className="flex flex-col min-w-0 border-l border-slate-200 bg-slate-50 overflow-hidden">
      {/* 패널 헤더 — sticky */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5">
        <button
          onClick={() => setRefWeek(prevWeekStr)}
          disabled={!canGoPrev}
          className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          title="이전 주"
        >
          ◀
        </button>

        <select
          value={refWeek}
          onChange={e => setRefWeek(e.target.value)}
          className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
        >
          {weekOptions.map(w => (
            <option key={w} value={w}>
              {w}{histSet.has(w) ? '' : ' (없음)'}
            </option>
          ))}
        </select>

        <button
          onClick={() => setRefWeek(nextWeekStr)}
          disabled={!canGoNext}
          className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          title="다음 주"
        >
          ▶
        </button>
      </div>

      {/* 패널 본문 — 독립 스크롤 */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">

        {status === 'loading' && (
          <p className="text-center text-xs text-slate-400 py-10">불러오는 중...</p>
        )}

        {/* 상태 1: 이력 자체가 없음 → 작성 팁 */}
        {status !== 'loading' && histories.length === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 text-center py-1">첫 보고서를 작성 중이에요!</p>
            {TIPS.map(tip => (
              <div key={tip.label} className="bg-white rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-700 mb-2">{tip.icon} {tip.label}</p>
                <ul className="space-y-1">
                  {tip.lines.map(line => (
                    <li key={line} className="text-xs text-slate-500">· {line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* 상태 2: 이력 있으나 해당 주 없음 */}
        {status === 'notfound' && histories.length > 0 && (
          <div className="text-center py-10">
            <p className="text-xs text-slate-400 mb-3">{refWeek} 보고서가 없습니다.</p>
            <button
              onClick={goToLatest}
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-xs font-medium hover:bg-blue-100 transition-colors"
            >
              최근 보고서로 이동 →
            </button>
          </div>
        )}

        {status === 'error' && (
          <p className="text-center text-xs text-red-400 py-10">불러올 수 없습니다.</p>
        )}

        {/* 상태 3: 정상 → 항목 표시 + 복사 버튼 */}
        {status === 'found' && refReport && (
          <>
            {refReport.done?.length > 0 && (
              <RefSection label="한 일">
                {refReport.done.map((d, i) => (
                  <RefItem
                    key={d.id ?? i}
                    text={d.task_name}
                    sub={d.result_or_deadline || null}
                    onCopy={() => onAppendDone({ task: d.task_name, result: '' })}
                  />
                ))}
              </RefSection>
            )}
            {refReport.plan?.length > 0 && (
              <RefSection label="계획">
                {refReport.plan.map((p, i) => (
                  <RefItem
                    key={p.id ?? i}
                    text={p.task_name}
                    onCopy={() => onAppendPlan({ task: p.task_name, deadline: '' })}
                  />
                ))}
              </RefSection>
            )}
            {refReport.issues?.length > 0 && (
              <RefSection label="이슈">
                {refReport.issues.map((issue, i) => (
                  <RefIssueItem
                    key={issue.id ?? i}
                    level={issue.level}
                    text={issue.content}
                    onCopy={() => onAppendIssue({ level: issue.level, content: issue.content })}
                  />
                ))}
              </RefSection>
            )}
            {!refReport.done?.length && !refReport.plan?.length && !refReport.issues?.length && (
              <p className="text-center text-xs text-slate-400 py-10">작성된 항목이 없습니다.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── 레이아웃 그리드 클래스 ────────────────────────────────────────
const LAYOUT_GRID_CLS = {
  wide:  'grid-cols-[3fr_2fr]',
  equal: 'grid-cols-[1fr_1fr]',
};

// ── 메인 페이지 ───────────────────────────────────────────────────
export default function ReportWritePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const yearWeek = toYearWeek();
  const quarter  = toReportQuarter();
  const kpiQuery = toKpiQuery();

  const [tab,    setTab]    = useState('report');
  const [layout, setLayout] = useState('wide');

  const [report,    setReport]    = useState(null);
  const [kpiGoals,  setKpiGoals]  = useState([]);
  const [histories, setHistories] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [saving,    setSaving]    = useState(false);
  const [toast,     setToast]     = useState({ message: '', type: 'success' });

  // 폼 상태 (리프팅 — RefPanel의 복사 콜백이 여기를 직접 업데이트)
  const [memo,    setMemo]    = useState('');
  const [done,    setDone]    = useState([emptyDone()]);
  const [plan,    setPlan]    = useState([emptyPlan()]);
  const [issues,  setIssues]  = useState([]);
  const [actuals, setActuals] = useState({});

  const showToast = (msg, type = 'success') => {
    setToast({ message: msg, type });
    setTimeout(() => setToast({ message: '', type: 'success' }), 3000);
  };

  // 보고서 데이터를 폼 상태에 적용
  const applyReport = useCallback((r) => {
    if (!r) return;
    setMemo(r.memo ?? '');
    setDone(r.done?.length
      ? r.done.map(d => ({ task: d.task_name, result: d.result_or_deadline ?? '' }))
      : [emptyDone()]
    );
    setPlan(r.plan?.length
      ? r.plan.map(p => ({ task: p.task_name, deadline: p.result_or_deadline ?? '' }))
      : [emptyPlan()]
    );
    setIssues(r.issues?.map(i => ({ level: i.level, content: i.content })) ?? []);
    const map = {};
    r.kpi_actuals?.forEach(a => { map[a.kpi_goal_id] = String(a.achieved); });
    setActuals(map);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reportRes, goalsRes, historiesRes] = await Promise.allSettled([
        getReport(yearWeek),
        getGoals({ year: kpiQuery.year, quarter: kpiQuery.quarter }),
        getReports(),
      ]);
      if (reportRes.status    === 'fulfilled') { setReport(reportRes.value.data); applyReport(reportRes.value.data); }
      if (goalsRes.status     === 'fulfilled') setKpiGoals(goalsRes.value.data);
      if (historiesRes.status === 'fulfilled') setHistories(historiesRes.value.data);
    } finally {
      setLoading(false);
    }
  }, [yearWeek, kpiQuery.year, kpiQuery.quarter, applyReport]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSaveReport = async (payload) => {
    setSaving(true);
    try {
      const res = await saveReport(payload);
      setReport(res.data);
      showToast(payload.status === 'submitted' ? '제출되었습니다!' : '임시저장했습니다.');
    } catch (e) {
      showToast(e.response?.data?.error ?? '저장에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKpiGoals = async (payload) => {
    setSaving(true);
    try {
      const res = await saveGoals(payload);
      setKpiGoals(res.data);
      showToast('KPI 목표를 저장했습니다.');
    } catch (e) {
      showToast(e.response?.data?.error ?? 'KPI 저장에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try { await logoutApi(); } catch { /* ignore */ }
    signOut();
    navigate('/login', { replace: true });
  };

  // RefPanel → 왼쪽 폼 복사 콜백
  const appendDone  = useCallback((item) => setDone(prev  => [...prev, item]),  []);
  const appendPlan  = useCallback((item) => setPlan(prev  => [...prev, item]),  []);
  const appendIssue = useCallback((item) => setIssues(prev => [...prev, item]), []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-slate-400 text-sm">불러오는 중...</p>
      </div>
    );
  }

  const showSplit = tab === 'report' && layout !== 'full';

  const reportTabProps = {
    yearWeek, quarter, report, kpiGoals,
    onSave: handleSaveReport, saving,
    memo, setMemo, done, setDone,
    plan, setPlan, issues, setIssues,
    actuals, setActuals,
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <Header user={user} onLogout={handleLogout} />
      <TabBar active={tab} onChange={setTab} layout={layout} onLayoutChange={setLayout} />
      <Toast message={toast.message} type={toast.type} />

      {tab === 'report' ? (
        showSplit ? (
          <div className={`flex-1 grid ${LAYOUT_GRID_CLS[layout]} overflow-hidden min-h-0`}>
            <ReportTab {...reportTabProps} />
            <RefPanel
              currentYearWeek={yearWeek}
              histories={histories}
              onAppendDone={appendDone}
              onAppendPlan={appendPlan}
              onAppendIssue={appendIssue}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-hidden min-h-0">
            <ReportTab {...reportTabProps} />
          </div>
        )
      ) : (
        <div className="flex-1 overflow-hidden min-h-0">
          <KpiTab
            kpiQuery={kpiQuery}
            kpiGoals={kpiGoals}
            onGoalsSaved={handleSaveKpiGoals}
            saving={saving}
          />
        </div>
      )}
    </div>
  );
}
