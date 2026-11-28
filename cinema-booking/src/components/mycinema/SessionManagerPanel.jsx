import { useEffect, useState } from 'react';
import { Loader2, LogOut, Monitor, ShieldAlert, Smartphone } from 'lucide-react';
import myCinemaApi from '../../api/myCinemaApi';
import useAuth from '../../hooks/useAuth';
import { formatDateTime } from '../../utils/format';

export default function SessionManagerPanel({ refreshKey = 0 }) {
  const { applyAuthSession } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadSessions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await myCinemaApi.getSessions();
      if (res?.success && Array.isArray(res.data)) {
        setSessions(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách phiên đăng nhập.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [refreshKey]);

  const handleRevokeOne = async (sessionId) => {
    if (busyId) return;
    setBusyId(sessionId);
    setError('');
    setMessage('');
    try {
      await myCinemaApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setMessage('Đã thu hồi phiên đăng nhập thành công.');
    } catch (err) {
      setError(err.response?.data?.message || 'Thu hồi phiên thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    if (revokingAll) return;
    setRevokingAll(true);
    setError('');
    setMessage('');
    try {
      const res = await myCinemaApi.revokeOtherSessions();
      if (res?.success && res.data) {
        applyAuthSession(res.data);
        setMessage('Đã đăng xuất khỏi tất cả các thiết bị khác.');
        await loadSessions();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể thu hồi các phiên khác.');
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#101014] border border-white/10 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/8 pb-4">
        <div>
          <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-amber-400">
            Quản lý thiết bị & phiên
          </span>
          <h3 className="text-lg font-bold text-[#F5F3EF] mt-1">Phiên đăng nhập đang hoạt động</h3>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Kiểm tra các thiết bị đã đăng nhập vào tài khoản My Cinema của bạn và thu hồi ngay nếu phát hiện bất thường.
          </p>
        </div>

        {sessions.some((s) => !s.current) && (
          <button
            type="button"
            disabled={revokingAll}
            onClick={handleRevokeOthers}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 transition cursor-pointer disabled:opacity-50"
          >
            {revokingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
            Đăng xuất tất cả thiết bị khác
          </button>
        )}
      </div>

      {message && (
        <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2.5">
          {message}
        </p>
      )}
      {error && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" /> {error}
        </p>
      )}

      {loading ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-[#D71932]" />
        </div>
      ) : sessions.length === 0 ? (
        <p className="text-xs text-[#71717A] py-4">
          Phiên hiện tại đang hoạt động. Các phiên mới đăng nhập sẽ hiển thị tại đây.
        </p>
      ) : (
        <div className="space-y-2.5">
          {sessions.map((s) => {
            const isMobile = /iOS|Android/i.test(s.deviceLabel || '');
            return (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/8"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-white/6 flex items-center justify-center text-[#A1A1AA] shrink-0">
                    {isMobile ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold text-[#F5F3EF] truncate">
                        {s.deviceLabel || 'Trình duyệt Web'}
                      </p>
                      {s.current && (
                        <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Thiết bị này
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#71717A] mt-0.5">
                      IP: {s.ipAddress || '—'} • Hoạt động: {formatDateTime(s.lastSeenAt || s.createdAt)}
                    </p>
                  </div>
                </div>

                {!s.current && (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleRevokeOne(s.id)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[11px] font-medium text-[#A1A1AA] hover:text-rose-300 border border-white/10 transition cursor-pointer"
                  >
                    {busyId === s.id ? 'Đang thu hồi...' : 'Thu hồi'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
