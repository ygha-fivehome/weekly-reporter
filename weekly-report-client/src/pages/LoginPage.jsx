import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMembers, login } from '../api/auth';
import { useAuth } from '../context/AuthContext';

const PIN_LENGTH = 4;

export default function LoginPage() {
  const navigate  = useNavigate();
  const { signIn } = useAuth();

  const [members,  setMembers]  = useState([]);
  const [selected, setSelected] = useState(null);  // { id, name, role }
  const [pin,      setPin]      = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  useEffect(() => {
    getMembers()
      .then(res => setMembers(res.data))
      .catch(() => setError('팀원 목록을 불러올 수 없습니다.'));
  }, []);

  const handleSelect = (member) => {
    setSelected(member);
    setPin('');
    setError('');
  };

  const handlePinKey = (digit) => {
    if (pin.length < PIN_LENGTH) setPin(prev => prev + digit);
  };

  const handlePinDelete = () => setPin(prev => prev.slice(0, -1));

  const handleSubmit = async () => {
    if (pin.length !== PIN_LENGTH) return;
    setLoading(true);
    setError('');
    try {
      const res = await login(selected.id, pin);
      signIn(res.data.user);
      navigate(res.data.user.role === 'manager' ? '/dashboard' : '/report/write', { replace: true });
    } catch (e) {
      setError(e.response?.data?.error ?? '로그인에 실패했습니다.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const managers = members.filter(m => m.role === 'manager');
  const regular  = members.filter(m => m.role === 'member');

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* 헤더 */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-slate-800">주간 보고 시스템</h1>
          <p className="text-slate-500 mt-1 text-sm">이름을 선택하고 PIN을 입력하세요</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          {/* 이름 선택 */}
          {!selected ? (
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">팀원</p>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {regular.map(m => (
                  <button
                    key={m.id}
                    onClick={() => handleSelect(m)}
                    className="py-3 px-4 rounded-xl border border-slate-200 text-slate-700 font-medium text-sm hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 transition-colors text-left"
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {managers.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">팀장</p>
                  <div className="grid grid-cols-2 gap-2">
                    {managers.map(m => (
                      <button
                        key={m.id}
                        onClick={() => handleSelect(m)}
                        className="py-3 px-4 rounded-xl border border-amber-200 text-amber-700 font-medium text-sm hover:border-amber-400 hover:bg-amber-50 transition-colors text-left"
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {error && <p className="mt-4 text-sm text-red-500 text-center">{error}</p>}
            </div>
          ) : (
            /* PIN 입력 */
            <div>
              <button
                onClick={() => { setSelected(null); setPin(''); setError(''); }}
                className="flex items-center gap-1 text-sm text-slate-400 hover:text-slate-600 mb-4 transition-colors"
              >
                ← 다시 선택
              </button>

              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-blue-100 text-blue-700 font-bold text-lg mb-2">
                  {selected.name[0]}
                </div>
                <p className="font-semibold text-slate-800">{selected.name}</p>
                <p className="text-xs text-slate-400">
                  {selected.role === 'manager' ? '팀장' : '팀원'}
                </p>
              </div>

              {/* PIN 도트 표시 */}
              <div className="flex justify-center gap-4 mb-6">
                {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                  <div
                    key={i}
                    className={`w-4 h-4 rounded-full transition-all ${
                      i < pin.length ? 'bg-blue-600' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>

              {/* 숫자 키패드 */}
              <div className="grid grid-cols-3 gap-2 mb-4">
                {[1,2,3,4,5,6,7,8,9].map(d => (
                  <button
                    key={d}
                    onClick={() => handlePinKey(String(d))}
                    disabled={loading}
                    className="py-4 rounded-xl text-lg font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 transition-colors disabled:opacity-40"
                  >
                    {d}
                  </button>
                ))}
                <div />
                <button
                  onClick={() => handlePinKey('0')}
                  disabled={loading}
                  className="py-4 rounded-xl text-lg font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 transition-colors disabled:opacity-40"
                >
                  0
                </button>
                <button
                  onClick={handlePinDelete}
                  disabled={loading}
                  className="py-4 rounded-xl text-lg font-medium text-slate-500 bg-slate-50 hover:bg-slate-100 transition-colors disabled:opacity-40"
                >
                  ⌫
                </button>
              </div>

              {error && <p className="text-sm text-red-500 text-center mb-3">{error}</p>}

              <button
                onClick={handleSubmit}
                disabled={pin.length !== PIN_LENGTH || loading}
                className="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 active:bg-blue-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {loading ? '확인 중...' : '로그인'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
