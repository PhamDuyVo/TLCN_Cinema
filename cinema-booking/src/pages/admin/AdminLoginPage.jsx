import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Ticket, Mail, Lock, Eye, EyeOff,
  AlertCircle, ArrowLeft, Loader2, Film, BarChart3,
  Building2, QrCode, Popcorn, Receipt
} from 'lucide-react';
import authApi from '../../api/authApi';
import useAuth from '../../hooks/useAuth';
import { dataOf, errorMessage } from '../../utils/booking';

export default function AdminLoginPage({ portal = 'admin' }) {
  const { user, loading, handleLoginSuccess } = useAuth();
  const navigate = useNavigate();
  const isStaff = portal === 'staff';
  const home = isStaff ? '/staff/pos' : '/admin';
  const permitted = (role) => role?.toLowerCase() === (isStaff ? 'staff' : 'admin');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#09090B] text-zinc-200 flex items-center justify-center p-6" role="status">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Loader2 className={`w-5 h-5 animate-spin ${isStaff ? 'text-amber-500' : 'text-red-500'}`} />
          <span>Đang kiểm tra phiên đăng nhập…</span>
        </div>
      </main>
    );
  }

  if (user && permitted(user.role)) return <Navigate to={home} replace />;

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const data = dataOf(await authApi.login({ email: email.trim(), password }));
      if (!permitted(data.user?.role)) {
        throw new Error(
          isStaff
            ? 'Tài khoản này không có quyền truy cập cổng Nhân viên (STAFF).'
            : 'Tài khoản này không có quyền truy cập cổng Quản trị (ADMIN).'
        );
      }
      handleLoginSuccess(data.user, data.accessToken ?? data.token, data.refreshToken);
      navigate(home, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const PortalIcon = isStaff ? Ticket : ShieldCheck;

  const visualPanel = isStaff ? (
    /* STAFF PORTAL VISUAL: Warm Amber Box-Office & Concession */
    <section className="relative hidden lg:flex lg:w-[56%] flex-col justify-between p-10 xl:p-14 overflow-hidden bg-[#120F0A]">
      <img
        src="/images/concession-combo-banner.jpg"
        alt="Quầy vé và bắp nước UTE Cinema"
        className="absolute inset-0 w-full h-full object-cover scale-105 opacity-70"
      />
      <div className="absolute inset-0 bg-gradient-to-tr from-[#0B0D12] via-[#120F0A]/75 to-amber-950/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-transparent to-transparent" />

      <div className="relative z-10 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 backdrop-blur-md">
          <Ticket className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-amber-300">UTE Cinema · Box Office POS</span>
        </div>
        <span className="text-xs font-mono text-zinc-400 bg-black/40 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
          CA TRỰC TẠI QUẦY
        </span>
      </div>

      <div className="relative z-10 space-y-6 max-w-xl">
        <div className="space-y-3">
          <h2 className="text-4xl xl:text-5xl font-black tracking-tight text-white leading-[1.12]">
            Bán vé nhanh gọn. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400">
              Soát vé chuẩn xác.
            </span>
          </h2>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Đồng bộ sơ đồ ghế thời gian thực với hệ thống đặt vé trực tuyến, hỗ trợ quét mã QR tại cửa phòng chiếu và quản lý tình trạng bắp nước ngay trong ca trực.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <Receipt className="w-5 h-5 text-amber-400" />
            <p className="text-xs font-bold text-white">Bán vé POS</p>
            <p className="text-[11px] text-zinc-400">Tiền mặt, QR & in vé nhiệt tại quầy</p>
          </div>
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <QrCode className="w-5 h-5 text-amber-400" />
            <p className="text-xs font-bold text-white">Soát vé QR</p>
            <p className="text-[11px] text-zinc-400">Quét camera & chống trùng lặp</p>
          </div>
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <Popcorn className="w-5 h-5 text-amber-400" />
            <p className="text-xs font-bold text-white">Quầy Combo</p>
            <p className="text-[11px] text-zinc-400">Giao bắp nước & tắt món hết hàng</p>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between text-xs text-zinc-400 border-t border-white/10 pt-5">
        <span>Phân hệ Nhân viên Cụm Rạp</span>
        <span>UTE Cinema Operations</span>
      </div>
    </section>
  ) : (
    /* ADMIN PORTAL VISUAL: Crimson Editorial Cinema Hall */
    <section className="relative hidden lg:flex lg:w-[56%] flex-col justify-between p-10 xl:p-14 overflow-hidden bg-[#09090B]">
      <img
        src="/images/cinema-hall-editorial.jpg"
        alt="Không gian phòng chiếu UTE Cinema"
        className="absolute inset-0 w-full h-full object-cover scale-105 opacity-65"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#09090B] via-[#09090B]/75 to-red-950/45" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-transparent" />

      <div className="relative z-10 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-red-500/15 border border-red-500/30 backdrop-blur-md">
          <ShieldCheck className="w-4 h-4 text-red-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-red-300">UTE Cinema · Admin Portal</span>
        </div>
        <span className="text-xs font-mono text-zinc-400 bg-black/40 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
          EXECUTIVE CONTROL
        </span>
      </div>

      <div className="relative z-10 space-y-6 max-w-xl">
        <div className="space-y-3">
          <h2 className="text-4xl xl:text-5xl font-black tracking-tight text-white leading-[1.12]">
            Trung tâm điều hành <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-rose-400 to-red-500">
              Hệ thống rạp chiếu.
            </span>
          </h2>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Kiểm soát toàn diện danh mục phim, lịch chiếu, sơ đồ phòng ghế, khuyến mãi, combo bắp nước, phân quyền nhân sự và thống kê doanh thu tập trung.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <Film className="w-5 h-5 text-red-400" />
            <p className="text-xs font-bold text-white">Phim & Lịch chiếu</p>
            <p className="text-[11px] text-zinc-400">Quản lý media S3 & suất chiếu</p>
          </div>
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <Building2 className="w-5 h-5 text-red-400" />
            <p className="text-xs font-bold text-white">Cụm rạp & Ghế</p>
            <p className="text-[11px] text-zinc-400">Tùy chỉnh sơ đồ & lối đi phòng</p>
          </div>
          <div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 space-y-2">
            <BarChart3 className="w-5 h-5 text-red-400" />
            <p className="text-xs font-bold text-white">Doanh thu & Đơn</p>
            <p className="text-[11px] text-zinc-400">Báo cáo realtime & đối soát</p>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between text-xs text-zinc-400 border-t border-white/10 pt-5">
        <span>Phân hệ Quản trị Hệ thống</span>
        <span>UTE Cinema Enterprise</span>
      </div>
    </section>
  );

  const formPanel = (
    <section
      className={`flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-12 relative ${
        isStaff ? 'bg-[#0B0E14]' : 'bg-[#0C0C10]'
      }`}
    >
      {/* Mobile subtle backdrop banner */}
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Về trang khách hàng
        </Link>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border ${
            isStaff
              ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
              : 'bg-red-500/10 text-red-400 border-red-500/25'
          }`}
        >
          <PortalIcon className="w-3 h-3" />
          {isStaff ? 'Staff POS' : 'Admin Portal'}
        </span>
      </div>

      <div className="w-full max-w-[400px] mx-auto my-8 space-y-6">
        {/* Mobile visual header strip */}
        <div className="lg:hidden relative h-28 rounded-2xl overflow-hidden border border-white/10">
          <img
            src={isStaff ? '/images/concession-combo-banner.jpg' : '/images/cinema-hall-editorial.jpg'}
            alt={isStaff ? 'Staff POS' : 'Admin Portal'}
            className="w-full h-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex items-end p-4">
            <span className="text-xs font-bold tracking-wide text-white uppercase">
              {isStaff ? 'UTE Cinema · Quầy vé & Soát vé' : 'UTE Cinema · Trung tâm Quản trị'}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg ${
              isStaff
                ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-900/30'
                : 'bg-gradient-to-br from-red-600 to-rose-700 shadow-red-900/30'
            }`}
          >
            <PortalIcon className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white pt-1">
            {isStaff ? 'Đăng nhập Nhân viên' : 'Đăng nhập Quản trị viên'}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isStaff
              ? 'Sử dụng tài khoản nhân viên được phân cụm rạp để mở ca bán vé và soát vé QR.'
              : 'Nhập thông tin quản trị viên để truy cập bảng điều khiển hệ thống UTE Cinema.'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-red-300 text-xs leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="portal-email" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Email tài khoản
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="portal-email"
                  required
                  type="email"
                  autoComplete="username"
                  disabled={busy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isStaff ? 'staff@utecinema.vn' : 'admin@utecinema.vn'}
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 transition disabled:opacity-50 ${
                    isStaff
                      ? 'focus:border-amber-500/80 focus:ring-amber-500/15'
                      : 'focus:border-red-500/80 focus:ring-red-500/15'
                  }`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="portal-password" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="portal-password"
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className={`w-full pl-10 pr-10 py-2.5 rounded-xl bg-zinc-950/80 border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 transition disabled:opacity-50 ${
                    isStaff
                      ? 'focus:border-amber-500/80 focus:ring-amber-500/15'
                      : 'focus:border-red-500/80 focus:ring-red-500/15'
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full py-3 rounded-xl font-bold text-sm text-white shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
              isStaff
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-950/40'
                : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-red-950/40'
            }`}
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Đang xác thực…
              </>
            ) : isStaff ? (
              'Mở ca & Đăng nhập POS'
            ) : (
              'Đăng nhập cổng Quản trị'
            )}
          </button>
        </form>
      </div>

      <div className="flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/80 pt-4">
        <span>UTE Cinema Internal Access</span>
        <Link
          to={isStaff ? '/admin/login' : '/staff/login'}
          className="text-zinc-400 hover:text-white underline underline-offset-4 transition"
        >
          {isStaff ? 'Chuyển sang cổng Admin' : 'Chuyển sang cổng Staff POS'}
        </Link>
      </div>
    </section>
  );

  /* Admin: Visual Left + Form Right | Staff: Form Left + Visual Right */
  return (
    <main className="min-h-screen w-full flex bg-[#09090B] text-zinc-100">
      {isStaff ? (
        <>
          {formPanel}
          {visualPanel}
        </>
      ) : (
        <>
          {visualPanel}
          {formPanel}
        </>
      )}
    </main>
  );
}
