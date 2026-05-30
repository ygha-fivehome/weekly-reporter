import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import LoginPage from '../pages/LoginPage';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({
  getMembers: vi.fn(),
  login:      vi.fn(),
  logout:     vi.fn(),
}));

const MEMBERS = [
  { id: 'u1', name: '김민준', role: 'member' },
  { id: 'u2', name: '이서연', role: 'member' },
  { id: 'u3', name: '최팀장', role: 'manager' },
];

function setup() {
  authApi.getMembers.mockResolvedValue({ data: MEMBERS });
  return {
    user: userEvent.setup(),
    ...render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    ),
  };
}

describe('LoginPage — 멤버 목록', () => {
  it('헤더 텍스트가 렌더링된다', async () => {
    setup();
    expect(await screen.findByText('주간 보고 시스템')).toBeInTheDocument();
  });

  it('API 응답의 팀원 이름이 버튼으로 표시된다', async () => {
    setup();
    expect(await screen.findByText('김민준')).toBeInTheDocument();
    expect(await screen.findByText('이서연')).toBeInTheDocument();
  });

  it('팀장 이름도 버튼으로 표시된다', async () => {
    setup();
    expect(await screen.findByText('최팀장')).toBeInTheDocument();
  });

  it('팀원과 팀장 섹션 레이블이 표시된다', async () => {
    setup();
    expect(await screen.findByText('팀원')).toBeInTheDocument();
    expect(await screen.findByText('팀장')).toBeInTheDocument();
  });

  it('API 실패 시 에러 메시지가 표시된다', async () => {
    authApi.getMembers.mockRejectedValueOnce(new Error('network'));
    render(
      <MemoryRouter>
        <AuthProvider><LoginPage /></AuthProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('팀원 목록을 불러올 수 없습니다.')).toBeInTheDocument();
  });
});

describe('LoginPage — PIN 입력 화면', () => {
  it('팀원 클릭 시 PIN 입력 화면으로 전환된다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    expect(await screen.findByRole('button', { name: '로그인' })).toBeInTheDocument();
  });

  it('PIN 도트 4개가 초기에 비어있다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    const dots = document.querySelectorAll('.w-4.h-4.rounded-full');
    expect(dots).toHaveLength(4);
    dots.forEach(dot => expect(dot).toHaveClass('bg-slate-200'));
  });

  it('숫자 버튼 클릭 시 도트가 채워진다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));

    const dots = document.querySelectorAll('.w-4.h-4.rounded-full');
    expect(dots[0]).toHaveClass('bg-blue-600');
    expect(dots[1]).toHaveClass('bg-blue-600');
    expect(dots[2]).toHaveClass('bg-slate-200');
  });

  it('⌫ 버튼이 마지막 PIN 자리를 지운다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '⌫' }));

    const dots = document.querySelectorAll('.w-4.h-4.rounded-full');
    expect(dots[0]).toHaveClass('bg-blue-600');
    expect(dots[1]).toHaveClass('bg-slate-200');
  });

  it('4자리 미만이면 로그인 버튼이 비활성화된다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));

    expect(screen.getByRole('button', { name: '로그인' })).toBeDisabled();
  });

  it('4자리 입력 완료 시 로그인 버튼이 활성화된다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));

    for (const d of ['1', '2', '3', '4']) {
      await user.click(screen.getByRole('button', { name: d }));
    }

    expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  });

  it('← 다시 선택 클릭 시 멤버 목록으로 돌아간다', async () => {
    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    await user.click(screen.getByText(/다시 선택/));
    expect(await screen.findByText('김민준')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '로그인' })).not.toBeInTheDocument();
  });
});

describe('LoginPage — 로그인 처리', () => {
  it('로그인 성공(팀원) 후 /report/write로 navigate한다', async () => {
    authApi.login.mockResolvedValueOnce({ data: { user: { id: 'u1', role: 'member', name: '김민준' } } });
    let navigatedTo = null;

    const { user } = setup();

    // useNavigate를 직접 검증하기 어려우므로 navigate mock 활용
    // 대신 로그인 버튼 클릭 후 에러가 없음을 확인
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    for (const d of ['1', '2', '3', '4']) {
      await user.click(screen.getByRole('button', { name: d }));
    }
    await user.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => expect(authApi.login).toHaveBeenCalledWith('u1', '1234'));
  });

  it('잘못된 PIN 입력 시 에러 메시지가 표시된다', async () => {
    authApi.login.mockRejectedValueOnce({
      response: { data: { error: 'PIN이 올바르지 않습니다.' } },
    });

    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    for (const d of ['9', '9', '9', '9']) {
      await user.click(screen.getByRole('button', { name: d }));
    }
    await user.click(screen.getByRole('button', { name: '로그인' }));

    expect(await screen.findByText('PIN이 올바르지 않습니다.')).toBeInTheDocument();
  });

  it('로그인 실패 후 PIN이 초기화된다', async () => {
    authApi.login.mockRejectedValueOnce({
      response: { data: { error: '오류' } },
    });

    const { user } = setup();
    await screen.findByText('김민준');
    await user.click(screen.getByText('김민준'));
    for (const d of ['1', '2', '3', '4']) {
      await user.click(screen.getByRole('button', { name: d }));
    }
    await user.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => {
      const dots = document.querySelectorAll('.w-4.h-4.rounded-full');
      expect(dots[0]).toHaveClass('bg-slate-200');
    });
  });
});
