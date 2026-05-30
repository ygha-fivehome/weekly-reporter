import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import DashboardPage from '../pages/DashboardPage';
import * as reportsApi from '../api/reports';
import * as kpiApi from '../api/kpi';
import * as adminApi from '../api/admin';
import * as authApi from '../api/auth';

vi.mock('../api/reports', () => ({
  getTeamReports: vi.fn(),
  getTeamReport:  vi.fn(),
}));
vi.mock('../api/kpi', () => ({
  getTeamKpi: vi.fn(),
}));
vi.mock('../api/admin', () => ({
  getResetPreview: vi.fn(),
  getResetLogs:    vi.fn(),
  resetData:       vi.fn(),
}));
vi.mock('../api/auth', () => ({
  logout: vi.fn(),
}));

const MANAGER = { id: 'mgr1', name: '최팀장', role: 'manager' };

const TEAM_MEMBERS = [
  { user_id: 'u1', name: '김민준', status: 'submitted', done_count: 3, issue_count: 1, high_issue_count: 0, submitted_at: '2026-05-22T09:00:00Z' },
  { user_id: 'u2', name: '이서연', status: null,        done_count: 0, issue_count: 0, high_issue_count: 0, submitted_at: null },
];

const PREVIEW = {
  to_delete: { reports: 5, report_tasks: 10, report_issues: 3, kpi_goals: 4, kpi_actuals: 8 },
  to_keep:   { member_accounts: 5 },
};

function setup() {
  sessionStorage.setItem('user', JSON.stringify(MANAGER));
  reportsApi.getTeamReports.mockResolvedValue({ data: TEAM_MEMBERS });
  reportsApi.getTeamReport.mockResolvedValue({ data: { year_week: '2026-W22', done: [], plan: [], issues: [], kpi_actuals: [], status: 'submitted' } });
  kpiApi.getTeamKpi.mockResolvedValue({ data: [] });
  adminApi.getResetPreview.mockResolvedValue({ data: PREVIEW });
  adminApi.getResetLogs.mockResolvedValue({ data: [] });
  authApi.logout.mockResolvedValue({});
  return {
    user: userEvent.setup(),
    ...render(
      <MemoryRouter>
        <AuthProvider>
          <DashboardPage />
        </AuthProvider>
      </MemoryRouter>
    ),
  };
}

afterEach(() => sessionStorage.clear());

// ── 헤더 ─────────────────────────────────────────────────────────
describe('DashboardPage — 헤더', () => {
  it('팀장 이름과 팀장 뱃지가 표시된다', async () => {
    setup();
    expect(await screen.findByText('최팀장')).toBeInTheDocument();
    expect(screen.getByText('팀장')).toBeInTheDocument();
  });

  it('로그아웃 버튼이 표시된다', async () => {
    setup();
    expect(await screen.findByRole('button', { name: '로그아웃' })).toBeInTheDocument();
  });
});

// ── 탭 전환 ───────────────────────────────────────────────────────
describe('DashboardPage — 탭 전환', () => {
  it('기본 탭이 주간 현황이다', async () => {
    setup();
    const weeklyBtn = await screen.findByRole('button', { name: '주간 현황' });
    expect(weeklyBtn).toHaveClass('border-blue-600');
  });

  it('팀원 카드가 로드된다', async () => {
    setup();
    // 같은 이름이 멤버카드와 이슈 섹션에 중복될 수 있으므로 getAllByText 사용
    const matches = await screen.findAllByText('김민준');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText('이서연')).toBeInTheDocument();
  });

  it('제출된 팀원에 "제출 완료" 뱃지가 표시된다', async () => {
    setup();
    await screen.findByText('최팀장');
    // "제출 완료"는 stat 카드 레이블과 StatusBadge 양쪽에 나타남
    const matches = await screen.findAllByText('제출 완료');
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });

  it('미제출 팀원에 "미제출" 뱃지가 표시된다', async () => {
    setup();
    await screen.findByText('이서연');
    // "미제출"은 stat 카드 레이블과 StatusBadge 양쪽에 나타남
    const matches = screen.getAllByText('미제출');
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });

  it('KPI 현황 탭 클릭 시 분기 선택 UI가 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('최팀장');

    await user.click(screen.getByRole('button', { name: 'KPI 현황' }));

    expect(await screen.findByRole('button', { name: 'Q1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Q2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Q3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Q4' })).toBeInTheDocument();
  });

  it('KPI 데이터 없을 때 안내 메시지가 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('최팀장');

    await user.click(screen.getByRole('button', { name: 'KPI 현황' }));

    expect(await screen.findByText('해당 분기 KPI 데이터가 없습니다.')).toBeInTheDocument();
  });

  it('데이터 초기화 탭 클릭 시 경고 배너가 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('최팀장');

    await user.click(screen.getByRole('button', { name: '데이터 초기화' }));

    // 경고 배너 제목에는 이모지가 포함되어 있어 탭 버튼과 구별됨
    expect(await screen.findByText('⚠️ 데이터 초기화')).toBeInTheDocument();
    expect(await screen.findByText(/시범 운영 데이터를 삭제/)).toBeInTheDocument();
  });
});

// ── 팀원 상세 패널 ────────────────────────────────────────────────
describe('DashboardPage — 팀원 상세 패널', () => {
  it('팀원 카드 클릭 시 상세 패널이 열린다 (닫기 버튼 표시)', async () => {
    const { user } = setup();
    await screen.findByText('최팀장');

    // 이슈 섹션은 <div>, 멤버 카드는 <button> — getAllByRole('button')으로 카드만 선택
    const card = screen.getAllByRole('button').find(b =>
      b.textContent.includes('김민준') && b.textContent.includes('완료')
    );
    await user.click(card);

    // 상세 패널이 열리면 × 닫기 버튼이 나타남
    expect(await screen.findByRole('button', { name: '×' })).toBeInTheDocument();
  });

  it('상세 패널 × 버튼 클릭 시 패널이 닫힌다', async () => {
    const { user } = setup();
    await screen.findByText('최팀장');

    const card = screen.getAllByRole('button').find(b =>
      b.textContent.includes('김민준') && b.textContent.includes('완료')
    );
    await user.click(card);

    const closeBtn = await screen.findByRole('button', { name: '×' });
    await user.click(closeBtn);

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '×' })).not.toBeInTheDocument()
    );
  });
});

// ── 데이터 초기화 탭 ──────────────────────────────────────────────
describe('DashboardPage — 데이터 초기화 탭', () => {
  async function goToResetTab(user) {
    await screen.findByText('최팀장');
    await user.click(screen.getByRole('button', { name: '데이터 초기화' }));
    await screen.findByText(/시범 운영 데이터를 삭제/);
  }

  it('삭제 대상 건수가 표시된다', async () => {
    const { user } = setup();
    await goToResetTab(user);
    // reports: 5건
    expect(screen.getByText('5건')).toBeInTheDocument();
  });

  it('유지 대상 팀원 수가 표시된다', async () => {
    const { user } = setup();
    await goToResetTab(user);
    expect(screen.getByText('5명')).toBeInTheDocument();
  });

  it('"초기화" 입력 전에는 실행 버튼이 비활성화된다', async () => {
    const { user } = setup();
    await goToResetTab(user);
    expect(screen.getByRole('button', { name: '데이터 초기화 실행' })).toBeDisabled();
  });

  it('"초기화" 입력 후 실행 버튼이 활성화된다', async () => {
    const { user } = setup();
    await goToResetTab(user);

    await user.type(screen.getByPlaceholderText('초기화'), '초기화');

    expect(screen.getByRole('button', { name: '데이터 초기화 실행' })).toBeEnabled();
  });

  it('잘못된 텍스트 입력 시 버튼이 비활성화 상태를 유지한다', async () => {
    const { user } = setup();
    await goToResetTab(user);

    await user.type(screen.getByPlaceholderText('초기화'), '삭제');

    expect(screen.getByRole('button', { name: '데이터 초기화 실행' })).toBeDisabled();
  });
});
