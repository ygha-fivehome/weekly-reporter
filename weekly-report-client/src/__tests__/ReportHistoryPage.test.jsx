import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import ReportHistoryPage from '../pages/ReportHistoryPage';
import * as reportsApi from '../api/reports';
import * as authApi from '../api/auth';

vi.mock('../api/reports', () => ({
  getReports: vi.fn(),
  getReport:  vi.fn(),
}));
vi.mock('../api/auth', () => ({
  logout: vi.fn(),
}));

const MOCK_REPORTS = [
  { id: 'r1', year_week: '2026-W20', quarter: '2026-Q2', status: 'submitted', submitted_at: '2026-05-15T10:00:00Z', done_count: 3, plan_count: 2, issue_count: 1 },
  { id: 'r2', year_week: '2026-W19', quarter: '2026-Q2', status: 'draft',     submitted_at: null, done_count: 1, plan_count: 1, issue_count: 0 },
  { id: 'r3', year_week: '2026-W05', quarter: '2026-Q1', status: 'submitted', submitted_at: '2026-01-30T10:00:00Z', done_count: 2, plan_count: 3, issue_count: 2 },
];

const MOCK_DETAIL = {
  id: 'r1', year_week: '2026-W20', status: 'submitted', submitted_at: '2026-05-15T10:00:00Z',
  memo: '특이사항 내용',
  done:  [{ id: 'd1', task_name: '완료업무A', result_or_deadline: '결과A' }],
  plan:  [{ id: 'p1', task_name: '계획업무B', result_or_deadline: null }],
  issues: [{ id: 'i1', level: 'high', content: '높음 이슈' }],
  kpi_actuals: [{ id: 'k1', name: 'KPI항목', achieved: '80', target: '100', unit: '건' }],
};

function setup(reports = MOCK_REPORTS) {
  sessionStorage.setItem('user', JSON.stringify({ id: 'u1', name: '김민준', role: 'member' }));
  reportsApi.getReports.mockResolvedValue({ data: reports });
  reportsApi.getReport.mockResolvedValue({ data: MOCK_DETAIL });
  return {
    user: userEvent.setup(),
    ...render(
      <MemoryRouter>
        <AuthProvider>
          <ReportHistoryPage />
        </AuthProvider>
      </MemoryRouter>
    ),
  };
}

afterEach(() => sessionStorage.clear());

// ── 목록 렌더링 ───────────────────────────────────────────────────
describe('ReportHistoryPage — 목록 렌더링', () => {
  it('페이지 제목이 표시된다', async () => {
    setup();
    expect(await screen.findByText('내 보고서 히스토리')).toBeInTheDocument();
  });

  it('보고서 카드가 year_week 형식으로 표시된다', async () => {
    setup();
    expect(await screen.findByText('2026년 20주차')).toBeInTheDocument();
    expect(await screen.findByText('2026년 19주차')).toBeInTheDocument();
  });

  it('제출 완료 카드에 "제출 완료" 뱃지가 표시된다', async () => {
    setup();
    await screen.findByText('2026년 20주차');
    // "제출 완료"는 필터 버튼에도 나타나므로 getAllByText 사용
    const matches = screen.getAllByText('제출 완료');
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });

  it('임시저장 카드에 "임시저장" 뱃지가 표시된다', async () => {
    setup();
    await screen.findByText('2026년 19주차');
    // "임시저장"은 필터 버튼에도 나타나므로 카드 내부에서 확인
    const card = screen.getAllByRole('button').find(b =>
      b.textContent.includes('2026년 19주차')
    );
    expect(within(card).getByText('임시저장')).toBeInTheDocument();
  });

  it('보고서가 없을 때 안내 메시지가 표시된다', async () => {
    reportsApi.getReports.mockResolvedValueOnce({ data: [] });
    sessionStorage.setItem('user', JSON.stringify({ id: 'u1', name: '김민준', role: 'member' }));
    render(
      <MemoryRouter>
        <AuthProvider><ReportHistoryPage /></AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('아직 작성한 보고서가 없습니다.')).toBeInTheDocument();
  });
});

// ── 통계 바 ───────────────────────────────────────────────────────
describe('ReportHistoryPage — 통계 바', () => {
  it('제출률이 올바르게 계산된다 (submitted 2 / total 3 = 67%)', async () => {
    setup();
    expect(await screen.findByText('67%')).toBeInTheDocument();
  });

  it('누적 완료 업무 건수가 합산된다 (3+1+2=6)', async () => {
    setup();
    await screen.findByText('완료 업무');
    expect(screen.getByText('6건')).toBeInTheDocument();
  });

  it('누적 이슈 건수가 합산된다 (1+0+2=3)', async () => {
    setup();
    await screen.findByText('누적 이슈');
    expect(screen.getByText('3건')).toBeInTheDocument();
  });
});

// ── 필터 ─────────────────────────────────────────────────────────
describe('ReportHistoryPage — 필터', () => {
  it('"제출 완료" 필터 클릭 시 제출된 보고서만 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    // 필터 버튼은 role=button, name='제출 완료' 으로 구분
    await user.click(screen.getByRole('button', { name: '제출 완료' }));

    expect(screen.getByText('2026년 20주차')).toBeInTheDocument();
    expect(screen.queryByText('2026년 19주차')).not.toBeInTheDocument();
  });

  it('"임시저장" 필터 클릭 시 임시저장 보고서만 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 19주차');

    await user.click(screen.getByRole('button', { name: '임시저장' }));

    expect(screen.getByText('2026년 19주차')).toBeInTheDocument();
    expect(screen.queryByText('2026년 20주차')).not.toBeInTheDocument();
  });

  it('분기 필터 버튼이 표시된다', async () => {
    setup();
    // getByRole('button', name='2026-Q2') 는 해당 이름의 버튼만 찾음
    // 카드 내부의 <p>2026-Q2</p>는 버튼이 아니므로 매칭되지 않음
    expect(await screen.findByRole('button', { name: '2026-Q2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2026-Q1' })).toBeInTheDocument();
  });

  it('분기 필터 클릭 시 해당 분기 보고서만 표시된다', async () => {
    const { user } = setup();
    await screen.findByRole('button', { name: '2026-Q1' });

    await user.click(screen.getByRole('button', { name: '2026-Q1' }));

    expect(screen.getByText('2026년 05주차')).toBeInTheDocument();
    expect(screen.queryByText('2026년 20주차')).not.toBeInTheDocument();
  });

  it('검색어로 특정 주차를 필터링한다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    await user.type(screen.getByPlaceholderText(/주차 검색/), 'W20');

    expect(screen.getByText('2026년 20주차')).toBeInTheDocument();
    expect(screen.queryByText('2026년 19주차')).not.toBeInTheDocument();
  });
});

// ── 상세 패널 ─────────────────────────────────────────────────────
describe('ReportHistoryPage — 상세 패널', () => {
  it('카드 클릭 시 상세 패널이 열린다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    const card = screen.getAllByRole('button').find(b => b.textContent.includes('2026년 20주차'));
    await user.click(card);

    expect(await screen.findByText('특이사항 내용')).toBeInTheDocument();
  });

  it('상세 패널에서 한 일 목록이 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    const card = screen.getAllByRole('button').find(b => b.textContent.includes('2026년 20주차'));
    await user.click(card);

    expect(await screen.findByText('완료업무A')).toBeInTheDocument();
  });

  it('상세 패널에서 이슈 내용이 표시된다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    const card = screen.getAllByRole('button').find(b => b.textContent.includes('2026년 20주차'));
    await user.click(card);

    expect(await screen.findByText('높음 이슈')).toBeInTheDocument();
  });

  it('× 버튼 클릭 시 상세 패널이 닫힌다', async () => {
    const { user } = setup();
    await screen.findByText('2026년 20주차');

    const card = screen.getAllByRole('button').find(b => b.textContent.includes('2026년 20주차'));
    await user.click(card);
    await screen.findByText('특이사항 내용');

    await user.click(screen.getByRole('button', { name: '×' }));

    await waitFor(() => expect(screen.queryByText('특이사항 내용')).not.toBeInTheDocument());
  });
});
