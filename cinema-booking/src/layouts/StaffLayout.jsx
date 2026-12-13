import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import staffApi from '../api/staffApi';
import { dataOf, errorMessage, vietnamDate } from '../utils/booking';
import { formatCurrency } from '../utils/format';
import {
  Ticket,
  QrCode,
  Search,
  BarChart3,
  LogOut,
  MapPin,
  X,
  Banknote,
  CreditCard,
  AlertTriangle,
} from 'lucide-react';

export const StaffLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [staffProfile, setStaffProfile] = useState(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [shiftError, setShiftError] = useState('');
  const [shiftSummary, setShiftSummary] = useState(null);

  useEffect(() => {
    let active = true;
    const loadProfile = () => {
      staffApi
        .getMe()
        .then(dataOf)
        .then((profile) => {
          if (active) setStaffProfile(profile);
        })
        .catch(() => {
          // fallback gracefully if offline during initial render
        });
    };
    loadProfile();
    const timer = setInterval(loadProfile, 10000);
    const onVisible = () => {
      if (!document.hidden) loadProfile();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const isCinemaLocked = Boolean(
    staffProfile?.cinemaStatus && staffProfile.cinemaStatus.toLowerCase() !== 'active'
  );

  const openShiftModal = async () => {
    setShiftOpen(true);
    setShiftLoading(true);
    setShiftError('');
    try {
      const summary = dataOf(await staffApi.getShiftSummary({ date: vietnamDate() }));
      setShiftSummary(summary);
    } catch (e) {
      setShiftError(errorMessage(e));
    } finally {
      setShiftLoading(false);
    }
  };

  const navClass = ({ isActive }) =>
    `px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
      isActive
        ? 'bg-[#D71932] text-white'
        : 'text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#09090B] text-[#F5F3EF]">
      {/* Top Navbar */}
      <header className="print:hidden bg-[#101014] border-b border-white/10 px-4 sm:px-6 py-3 flex flex-wrap justify-between items-center gap-4 sticky top-0 z-30">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#D71932] text-white font-bold flex items-center justify-center text-xs font-mono-code">
              POS
            </span>
            <div>
              <span className="font-bold text-[#F5F3EF] text-sm tracking-wide block leading-tight">
                UTE CINEMA · STAFF
              </span>
              {staffProfile?.cinemaName && (
                <span className="text-[11px] text-[#A1A1AA] flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-[#D71932]" />
                  {staffProfile.cinemaName}
                </span>
              )}
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5 bg-[#17171C] p-1 rounded-xl border border-white/8">
            <NavLink to="/staff/pos" className={navClass}>
              <Ticket className="w-3.5 h-3.5" />
              Bán Vé (POS)
            </NavLink>
            <NavLink to="/staff/checkin" className={navClass}>
              <QrCode className="w-3.5 h-3.5" />
              Soát Vé QR
            </NavLink>
            <NavLink to="/staff/lookup" className={navClass}>
              <Search className="w-3.5 h-3.5" />
              Tra Cứu Vé
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openShiftModal}
            className="px-3 py-1.5 rounded-xl bg-[#17171C] hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F5F3EF] flex items-center gap-1.5 cursor-pointer transition"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#D71932]" />
            Báo cáo ca
          </button>

          <div className="hidden sm:block text-right">
            <span className="text-xs font-medium text-[#F5F3EF] block leading-tight">
              {staffProfile?.fullName || user?.full_name || 'Nhân viên'}
            </span>
            <span className="text-[10px] font-mono-code text-[#71717A] uppercase">
              {user?.role || 'staff'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/staff/login', { replace: true });
            }}
            className="text-xs bg-[#D71932]/90 hover:bg-[#D71932] text-white font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Thoát ca
          </button>
        </div>
      </header>

      {isCinemaLocked && (
        <div
          role="alert"
          className="print:hidden bg-amber-950/90 border-b border-amber-500/50 px-4 sm:px-6 py-3 text-amber-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Admin đang khóa rạp, hãy đợi thông báo mới nhất.</span>
        </div>
      )}

      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
        <Outlet context={{ staffProfile, isCinemaLocked }} />
      </main>

      {/* Shift Summary Modal */}
      {shiftOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="print:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[#101014] border border-white/10 rounded-2xl max-w-xl w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/8 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#F5F3EF]">Tổng Kết Ca Làm Việc</h2>
                <p className="text-xs text-[#71717A] mt-0.5">
                  {staffProfile?.cinemaName || 'UTE Cinema'} · Ngày {vietnamDate()}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng báo cáo ca"
                onClick={() => setShiftOpen(false)}
                className="p-1.5 rounded-lg bg-[#17171C] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {shiftLoading ? (
              <p className="text-sm text-[#A1A1AA] py-8 text-center">Đang tổng hợp dữ liệu ca…</p>
            ) : shiftError ? (
              <p className="text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-xl p-4">
                {shiftError}
              </p>
            ) : shiftSummary ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#17171C] border border-white/8 rounded-xl p-3">
                    <span className="text-[11px] text-[#71717A] block">Đơn POS</span>
                    <span className="text-lg font-bold font-mono-code text-[#F5F3EF]">
                      {shiftSummary.totalBookings}
                    </span>
                  </div>
                  <div className="bg-[#17171C] border border-white/8 rounded-xl p-3">
                    <span className="text-[11px] text-[#71717A] block">Vé đã bán</span>
                    <span className="text-lg font-bold font-mono-code text-[#F5F3EF]">
                      {shiftSummary.totalTicketsSold}
                    </span>
                  </div>
                  <div className="bg-[#17171C] border border-white/8 rounded-xl p-3">
                    <span className="text-[11px] text-[#71717A] block">Combo đã xuất</span>
                    <span className="text-lg font-bold font-mono-code text-[#F5F3EF]">
                      {shiftSummary.totalCombosSold}
                    </span>
                  </div>
                  <div className="bg-[#17171C] border border-white/8 rounded-xl p-3">
                    <span className="text-[11px] text-[#71717A] block">Vé đã soát</span>
                    <span className="text-lg font-bold font-mono-code text-emerald-400">
                      {shiftSummary.checkedInTickets}
                    </span>
                  </div>
                </div>

                <div className="bg-[#17171C] border border-white/8 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span className="flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5 text-emerald-400" /> Tiền mặt (CASH)
                    </span>
                    <span className="font-mono-code font-semibold text-[#F5F3EF]">
                      {formatCurrency(shiftSummary.cashRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span className="flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-sky-400" /> Chuyển khoản QR (BANK_QR)
                    </span>
                    <span className="font-mono-code font-semibold text-[#F5F3EF]">
                      {formatCurrency(shiftSummary.bankQrRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span className="flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-amber-400" /> Quẹt thẻ (CARD)
                    </span>
                    <span className="font-mono-code font-semibold text-[#F5F3EF]">
                      {formatCurrency(shiftSummary.cardRevenue)}
                    </span>
                  </div>
                  <div className="pt-2.5 border-t border-white/10 flex justify-between items-baseline">
                    <span className="font-semibold text-[#F5F3EF]">Tổng doanh thu trong ca</span>
                    <span className="text-xl font-bold font-mono-code text-[#D71932]">
                      {formatCurrency(shiftSummary.totalRevenue)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffLayout;
