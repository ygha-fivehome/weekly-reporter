import { render, screen } from '@testing-library/react';
import App from '../App';
import * as authApi from '../api/auth';
import * as reportsApi from '../api/reports';
import * as kpiApi from '../api/kpi';
import * as adminApi from '../api/admin';

vi.mock('../api/auth', () => ({
  getMembers: vi.fn().mockResolvedValue({ data: [] }),
  login:      vi.fn(),
  logout:     vi.fn(),
}));
vi.mock('../api/reports', () => ({
  getReports:     vi.fn().mockResolvedValue({ data: [] }),
  getReport:      vi.fn().mockRejectedValue({ response: { status: 404 } }),
  saveReport:     vi.fn(),
  updateReport:   vi.fn(),
  getTeamReports: vi.fn().mockResolvedValue({ data: [] }),
  getTeamReport:  vi.fn().mockResolvedValue({ data: {} }),
}));
vi.mock('../api/kpi', () => ({
  getGoals:    vi.fn().mockResolvedValue({ data: [] }),
  saveGoals:   vi.fn(),
  getActuals:  vi.fn().mockResolvedValue({ data: [] }),
  saveActuals: vi.fn(),
  getTeamKpi:  vi.fn().mockResolvedValue({ data: [] }),
}));
vi.mock('../api/admin', () => ({
  getResetPreview: vi.fn().mockResolvedValue({ data: { to_delete: {}, to_keep: { member_accounts: 0 } } }),
  getResetLogs:    vi.fn().mockResolvedValue({ data: [] }),
  resetData:       vi.fn(),
}));

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

// ── 비인증 사용자 ─────────────────────────────────────────────────
describe('비인증 사용자 접근 제어', () => {
  it('/dashboard 접근 시 로그인 화면으로 이동한다', async () => {
    renderAt('/dashboard');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('/report/write 접근 시 로그인 화면으로 이동한다', async () => {
    renderAt('/report/write');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('/report/history 접근 시 로그인 화면으로 이동한다', async () => {
    renderAt('/report/history');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });
});

// ── 팀원(member) 권한 ─────────────────────────────────────────────
describe('팀원(member) 권한 접근 제어', () => {
  beforeEach(() => {
    sessionStorage.setItem('user', JSON.stringify({ id: 'u1', name: '김민준', role: 'member' }));
  });

  it('/dashboard 접근 시 로그인 화면으로 리다이렉트된다', async () => {
    renderAt('/dashboard');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('/report/write는 정상 접근된다', async () => {
    renderAt('/report/write');
    // 로그인 화면 제목이 없어야 하고, 보고서 작성 탭 버튼이 있어야 함
    expect(await screen.findByRole('button', { name: '보고서 작성' })).toBeInTheDocument();
    expect(screen.queryByText('주간 보고 시스템')).not.toBeInTheDocument();
  });

  it('/report/history는 정상 접근된다', async () => {
    renderAt('/report/history');
    expect(await screen.findByText('내 보고서 히스토리')).toBeInTheDocument();
    expect(screen.queryByText('주간 보고 시스템')).not.toBeInTheDocument();
  });
});

// ── 팀장(manager) 권한 ───────────────────────────────────────────
describe('팀장(manager) 권한 접근 제어', () => {
  beforeEach(() => {
    sessionStorage.setItem('user', JSON.stringify({ id: 'mgr1', name: '최팀장', role: 'manager' }));
  });

  it('/dashboard는 정상 접근된다', async () => {
    renderAt('/dashboard');
    // 대시보드 탭이 렌더링됨
    expect(await screen.findByRole('button', { name: '주간 현황' })).toBeInTheDocument();
    expect(screen.queryByText('주간 보고 시스템')).not.toBeInTheDocument();
  });

  it('/report/write 접근 시 로그인 화면으로 리다이렉트된다', async () => {
    renderAt('/report/write');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('/report/history 접근 시 로그인 화면으로 리다이렉트된다', async () => {
    renderAt('/report/history');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });
});

// ── 루트 경로 리다이렉트 ─────────────────────────────────────────
describe('루트 경로 리다이렉트', () => {
  it('비인증 사용자의 / 접근 시 로그인으로 이동한다', async () => {
    renderAt('/');
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('팀원 로그인 상태의 / 접근 시 보고서 작성 페이지로 이동한다', async () => {
    sessionStorage.setItem('user', JSON.stringify({ id: 'u1', name: '김민준', role: 'member' }));
    renderAt('/');
    expect(await screen.findByRole('button', { name: '보고서 작성' })).toBeInTheDocument();
    expect(screen.queryByText('주간 보고 시스템')).not.toBeInTheDocument();
  });

  it('팀장 로그인 상태의 / 접근 시 대시보드로 이동한다', async () => {
    sessionStorage.setItem('user', JSON.stringify({ id: 'mgr1', name: '최팀장', role: 'manager' }));
    renderAt('/');
    expect(await screen.findByRole('button', { name: '주간 현황' })).toBeInTheDocument();
    expect(screen.queryByText('주간 보고 시스템')).not.toBeInTheDocument();
  });
});
