import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Film,
  Heart,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Play,
  QrCode,
  RefreshCw,
  Shield,
  Sparkles,
  Ticket,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import myCinemaApi from '../../api/myCinemaApi';
import bookingApi from '../../api/bookingApi';
import paymentApi from '../../api/paymentApi';
import useAuth from '../../hooks/useAuth';
import { useWatchlist } from '../../context/WatchlistContext';
import { useCinemaPortal } from '../../components/common/CinemaPortal';
import { CINEMA_EASE } from '../../components/common/CinemaMotion';
import { CinemaEmptyState, CinemaErrorState, toFriendlyError } from '../../components/common/CinemaStates';
import DigitalMembershipCard from '../../components/mycinema/DigitalMembershipCard';
import DigitalTicketUnfold from '../../components/mycinema/DigitalTicketUnfold';
import AvatarCropModal from '../../components/mycinema/AvatarCropModal';
import SecurePasswordJourney from '../../components/mycinema/SecurePasswordJourney';
import SessionManagerPanel from '../../components/mycinema/SessionManagerPanel';
import CinemaRecapPresentation from '../../components/mycinema/CinemaRecapPresentation';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';

const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'tickets', label: 'Vé của tôi', icon: Ticket },
  { id: 'passport', label: 'Cinema Passport', icon: Compass },
  { id: 'watchlist', label: 'Phim muốn xem', icon: Bookmark },
  { id: 'recap', label: 'Cinema Recap', icon: Sparkles },
  { id: 'profile', label: 'Hồ sơ', icon: UserIcon },
  { id: 'security', label: 'Bảo mật', icon: Shield },
];

const TICKET_FILTERS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'UPCOMING', label: 'Sắp chiếu' },
  { id: 'COMPLETED', label: 'Đã xem' },
  { id: 'PENDING', label: 'Chờ thanh toán' },
  { id: 'CANCELLED', label: 'Đã hủy' },
];

export default function MyCinemaPage({ defaultTab = 'overview' }) {
  const { user, updateProfile, syncUser, logout } = useAuth();
  const { toggleWatchlist } = useWatchlist();
  const { openPortal } = useCinemaPortal();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') || defaultTab;
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  );

  const [overview, setOverview] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [passport, setPassport] = useState(null);
  const [watchlist, setWatchlist] = useState([]);
  const [recap, setRecap] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ticketFilter, setTicketFilter] = useState('ALL');
  const [selectedTicketBooking, setSelectedTicketBooking] = useState(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  // Ticket actions
  const [payingCode, setPayingCode] = useState(null);
  const [cancellingCode, setCancellingCode] = useState(null);
  const [actionFeedback, setActionFeedback] = useState({ type: '', text: '' });

  // Profile form
  const [fullName, setFullName] = useState(user?.fullName || user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState({ type: '', text: '' });
  const [sessionRefreshKey, setSessionRefreshKey] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  useEffect(() => {
    setFullName(user?.fullName || user?.full_name || '');
    setPhone(user?.phone || '');
  }, [user]);

  const loadTabData = useCallback(
    async (tab = activeTab) => {
      if (!user) return;
      setLoading(true);
      setError('');
      try {
        if (tab === 'overview') {
          const res = await myCinemaApi.getOverview();
          setOverview(res.data);
          if (res.data?.profile) syncUser(res.data.profile);
        } else if (tab === 'tickets') {
          const res = await myCinemaApi.getTickets();
          setTickets(Array.isArray(res.data) ? res.data : []);
        } else if (tab === 'passport') {
          const res = await myCinemaApi.getPassport();
          setPassport(res.data);
        } else if (tab === 'watchlist') {
          const res = await myCinemaApi.getWatchlist();
          setWatchlist(Array.isArray(res.data) ? res.data : []);
        } else if (tab === 'recap') {
          const res = await myCinemaApi.getRecap();
          setRecap(res.data);
        } else if (tab === 'profile' && !overview) {
          const res = await myCinemaApi.getOverview();
          setOverview(res.data);
          if (res.data?.profile) syncUser(res.data.profile);
        }
      } catch (err) {
        setError(toFriendlyError(err.response?.data?.message || err.message));
      } finally {
        setLoading(false);
      }
    },
    [activeTab, user?.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setActionFeedback({ type: '', text: '' });
    setProfileNotice({ type: '', text: '' });
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'ALL') return tickets;
    return tickets.filter((b) => b.timeBucket === ticketFilter);
  }, [tickets, ticketFilter]);

  const handlePayWithPayPal = async (booking) => {
    if (payingCode) return;
    setPayingCode(booking.bookingCode);
    setActionFeedback({ type: '', text: '' });
    try {
      const createOrderFn = bookingApi.createPayPalOrder || paymentApi.createPayPalOrder;
      const res = dataOf(await createOrderFn(booking.bookingCode));
      if (res?.approveUrl) {
        window.location.href = res.approveUrl;
      } else {
        setActionFeedback({ type: 'error', text: 'Không thể tạo liên kết thanh toán PayPal.' });
      }
    } catch (e) {
      setActionFeedback({ type: 'error', text: 'Lỗi thanh toán PayPal: ' + errorMessage(e) });
    } finally {
      setPayingCode(null);
    }
  };

  const handleCancelBooking = async (booking) => {
    if (cancellingCode) return;
    const isPaid = booking.status === 'PAID';
    const msg = isPaid
      ? `Xác nhận hủy vé đơn ${booking.bookingCode}?\nKhoản tiền sẽ được hoàn trả theo chính sách thanh toán.`
      : `Xác nhận hủy đặt chỗ đơn ${booking.bookingCode}?`;
    if (!window.confirm(msg)) return;

    setCancellingCode(booking.bookingCode);
    setActionFeedback({ type: '', text: '' });
    try {
      await bookingApi.cancelBooking(booking.bookingCode);
      setActionFeedback({
        type: 'success',
        text: `Đã hủy đơn ${booking.bookingCode} thành công.`,
      });
      await loadTabData('tickets');
    } catch (e) {
      setActionFeedback({ type: 'error', text: `Hủy vé thất bại: ${errorMessage(e)}` });
    } finally {
      setCancellingCode(null);
    }
  };

  const handleAvatarUpload = async (file) => {
    const res = await myCinemaApi.uploadAvatar(file);
    if (res?.success && res.data) {
      syncUser(res.data);
      setOverview((prev) => (prev ? { ...prev, profile: res.data } : prev));
      setProfileNotice({ type: 'success', text: 'Ảnh đại diện mới đã được lưu lên Amazon S3.' });
    }
  };

  const handleAvatarDelete = async () => {
    try {
      const res = await myCinemaApi.deleteAvatar();
      if (res?.success && res.data) {
        syncUser(res.data);
        setOverview((prev) => (prev ? { ...prev, profile: res.data } : prev));
        setProfileNotice({ type: 'success', text: 'Đã gỡ ảnh đại diện.' });
      }
    } catch (err) {
      setProfileNotice({
        type: 'error',
        text: err.response?.data?.message || 'Không thể gỡ ảnh đại diện.',
      });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileNotice({ type: '', text: '' });
    setSavingProfile(true);
    try {
      const res = await updateProfile({ full_name: fullName, phone });
      if (res?.success) {
        setProfileNotice({ type: 'success', text: 'Cập nhật hồ sơ thành công.' });
      } else {
        setProfileNotice({ type: 'error', text: res?.message || 'Cập nhật thất bại.' });
      }
    } catch (err) {
      setProfileNotice({
        type: 'error',
        text: toFriendlyError(err.response?.data?.message || err.message),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveWatchlist = async (movieId) => {
    await toggleWatchlist(movieId);
    setWatchlist((prev) => prev.filter((m) => m.movieId !== movieId));
  };

  const handleCinematicLogout = () => {
    setLoggingOut(true);
    setTimeout(() => {
      logout();
      navigate('/');
    }, 360);
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-20 p-8 bg-[#101014] border border-white/10 rounded-2xl text-center">
        <AlertCircle className="w-10 h-10 text-[#D71932] mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-[#F5F3EF] mb-2">Bạn chưa đăng nhập</h2>
        <p className="text-xs text-[#A1A1AA] mb-6">
          Vui lòng đăng nhập để bước vào không gian My Cinema của riêng bạn.
        </p>
        <Link
          to="/login"
          className="inline-block px-6 py-2.5 rounded-xl bg-[#D71932] text-white text-xs font-semibold"
        >
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  return (
    <motion.main
      initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
      animate={{
        opacity: loggingOut ? 0 : 1,
        y: loggingOut ? -12 : 0,
        scale: loggingOut ? 0.985 : 1,
        filter: 'blur(0px)',
      }}
      transition={{ duration: 0.42, ease: CINEMA_EASE }}
      className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 text-[#F5F3EF]"
    >
      {/* Top Lounge Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <p className="text-[11px] font-mono-code uppercase tracking-[0.22em] text-[#D71932]">
            My Cinema • Private Lounge
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            Xin chào, {user.fullName || user.full_name}
          </h1>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Không gian điện ảnh cá nhân, ví vé điện tử và bảo mật tài khoản của bạn.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCinematicLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-xs font-medium text-[#A1A1AA] hover:text-rose-300 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Đăng xuất
        </button>
      </div>

      {/* Navigation Rail */}
      <div className="mt-6 mb-8 flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              className={`relative shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/[0.04]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="my-cinema-nav-pill"
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#D71932] shadow-lg shadow-[#D71932]/25"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content Stage */}
      {loading && activeTab !== 'security' && activeTab !== 'profile' ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#A1A1AA]">
          <Loader2 className="w-7 h-7 animate-spin text-[#D71932]" />
          <p className="text-xs">Đang chuẩn bị không gian My Cinema...</p>
        </div>
      ) : error && activeTab !== 'security' && activeTab !== 'profile' ? (
        <CinemaErrorState message={error} onRetry={() => loadTabData(activeTab)} />
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: CINEMA_EASE }}
          >
            {/* 1. OVERVIEW */}
            {activeTab === 'overview' && overview && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7">
                    <DigitalMembershipCard
                      user={overview.profile || user}
                      stats={overview.stats}
                      onEditAvatar={() => setAvatarModalOpen(true)}
                    />
                  </div>

                  {/* Next Screening Spotlight */}
                  <div className="lg:col-span-5 rounded-2xl bg-[#101014] border border-white/10 p-5 sm:p-6 flex flex-col justify-between">
                    {overview.nextScreening ? (
                      <>
                        <div>
                          <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-emerald-400">
                            Suất chiếu sắp tới
                          </span>
                          <div className="flex items-start gap-3.5 mt-3">
                            {overview.nextScreening.moviePoster && (
                              <img
                                src={overview.nextScreening.moviePoster}
                                alt={overview.nextScreening.movieTitle}
                                className="w-16 h-24 rounded-lg object-cover border border-white/15 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-[#F5F3EF] line-clamp-2">
                                {overview.nextScreening.movieTitle}
                              </h3>
                              <p className="text-xs text-[#A1A1AA] mt-1">
                                {overview.nextScreening.cinemaName} • {overview.nextScreening.hallName}
                              </p>
                              <p className="text-xs text-amber-300 font-medium mt-1">
                                {formatDateTime(overview.nextScreening.showtimeStart)}
                              </p>
                              <p className="text-[11px] font-mono-code text-[#71717A] mt-1">
                                Ghế: {(overview.nextScreening.seatNumbers || []).join(', ')}
                              </p>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedTicketBooking(overview.nextScreening)}
                          className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" /> Mở vé điện tử & QR
                        </button>
                      </>
                    ) : (
                      <div className="h-full flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#71717A]">
                            Suất chiếu sắp tới
                          </span>
                          <h3 className="text-base font-bold text-[#F5F3EF] mt-2">
                            Chưa có lịch chiếu sắp tới
                          </h3>
                          <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                            Khám phá lịch chiếu hôm nay hoặc chọn rạp gần bạn để đặt ghế đẹp nhất.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2.5 mt-4">
                          <Link
                            to="/movies"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition"
                          >
                            <Film className="w-3.5 h-3.5" /> Chọn phim ngay
                          </Link>
                          <Link
                            to="/cinemas"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F5F3EF] transition"
                          >
                            <MapPin className="w-3.5 h-3.5" /> Xem bản đồ rạp
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Real Statistics Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      label: 'Vé đã thanh toán',
                      value: overview.stats?.totalTickets ?? 0,
                      sub: `${overview.stats?.upcomingCount ?? 0} suất sắp chiếu`,
                    },
                    {
                      label: 'Phim đã xem',
                      value: overview.stats?.distinctMoviesWatched ?? 0,
                      sub: `${overview.stats?.distinctCinemasVisited ?? 0} cụm rạp đã ghé`,
                    },
                    {
                      label: 'Phim muốn xem',
                      value: overview.stats?.watchlistCount ?? 0,
                      sub: 'Đồng bộ trên tài khoản',
                    },
                    {
                      label: 'Tổng chi tiêu',
                      value: formatCurrency(overview.stats?.totalSpent || 0),
                      sub: `${overview.stats?.totalPaidBookings ?? 0} đơn hoàn tất`,
                    },
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[#101014] border border-white/10 p-4 sm:p-5"
                    >
                      <p className="text-[11px] uppercase tracking-wider text-[#71717A]">{item.label}</p>
                      <p className="text-xl sm:text-2xl font-bold text-[#F5F3EF] mt-1.5">{item.value}</p>
                      <p className="text-[11px] text-[#A1A1AA] mt-1">{item.sub}</p>
                    </div>
                  ))}
                </div>

                {/* Watchlist Preview */}
                {overview.latestWatchlist && overview.latestWatchlist.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold">Phim bạn đang lưu</h3>
                      <button
                        type="button"
                        onClick={() => switchTab('watchlist')}
                        className="text-xs text-[#D71932] hover:underline cursor-pointer"
                      >
                        Xem tất cả →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {overview.latestWatchlist.map((m) => (
                        <Link
                          key={m.movieId}
                          to={`/movies/${m.movieId}`}
                          className="group rounded-xl bg-[#101014] border border-white/10 overflow-hidden p-2.5 hover:border-white/25 transition"
                        >
                          <div className="aspect-[2/3] rounded-lg overflow-hidden bg-[#17171C]">
                            {m.posterUrl && (
                              <img
                                src={m.posterUrl}
                                alt={m.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                              />
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[#F5F3EF] truncate mt-2">
                            {m.title}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. TICKET WALLET */}
            {activeTab === 'tickets' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {TICKET_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTicketFilter(f.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                          ticketFilter === f.id
                            ? 'bg-[#D71932] border-[#D71932] text-white'
                            : 'bg-white/5 border-white/10 text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => loadTabData('tickets')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-[#A1A1AA] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Làm mới
                  </button>
                </div>

                {actionFeedback.text && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs ${
                      actionFeedback.type === 'error'
                        ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    }`}
                  >
                    {actionFeedback.text}
                  </div>
                )}

                {filteredTickets.length === 0 ? (
                  <CinemaEmptyState
                    title="Chưa có vé nào trong mục này"
                    description="Hãy chọn một bộ phim yêu thích và đặt vé để lưu trữ vé điện tử tại đây."
                    action={
                      <Link
                        to="/movies"
                        className="inline-block px-5 py-2.5 rounded-xl bg-[#D71932] text-white text-xs font-semibold"
                      >
                        Xem lịch chiếu
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {filteredTickets.map((booking) => (
                      <div
                        key={booking.bookingCode}
                        className="rounded-2xl bg-[#101014] border border-white/10 hover:border-white/20 p-5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          {booking.moviePoster && (
                            <img
                              src={booking.moviePoster}
                              alt={booking.movieTitle}
                              className="w-16 h-24 rounded-xl object-cover border border-white/10 shrink-0"
                            />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono-code text-[11px] px-2 py-0.5 rounded bg-white/8 text-[#A1A1AA]">
                                {booking.bookingCode}
                              </span>
                              <span
                                className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${
                                  booking.status === 'PAID'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
                                    ? 'bg-zinc-800 text-zinc-400'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {booking.status}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-[#F5F3EF] truncate">
                              {booking.movieTitle}
                            </h3>
                            <p className="text-xs text-[#A1A1AA]">
                              {booking.cinemaName} {booking.hallName ? `• ${booking.hallName}` : ''} •{' '}
                              {formatDateTime(booking.showtimeStart)}
                            </p>
                            <p className="text-xs text-[#71717A]">
                              Ghế:{' '}
                              <span className="font-mono-code text-[#F5F3EF]">
                                {(booking.seatNumbers || []).join(', ')}
                              </span>{' '}
                              • Tổng:{' '}
                              <span className="font-mono-code text-amber-300">
                                {formatCurrency(booking.finalAmount)}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {booking.status === 'PAID' && (
                            <button
                              type="button"
                              onClick={() => setSelectedTicketBooking(booking)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" /> Mở vé & QR
                            </button>
                          )}
                          {(booking.status === 'PENDING' || booking.status === 'PENDING_PAYMENT') && (
                            <button
                              type="button"
                              disabled={payingCode === booking.bookingCode}
                              onClick={() => handlePayWithPayPal(booking)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#09090B] text-xs font-semibold transition cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              {payingCode === booking.bookingCode ? 'Đang chuyển...' : 'Thanh toán PayPal'}
                            </button>
                          )}
                          {booking.status !== 'CANCELLED' &&
                            booking.status !== 'EXPIRED' &&
                            booking.timeBucket !== 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={cancellingCode === booking.bookingCode}
                                onClick={() => handleCancelBooking(booking)}
                                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-rose-300 transition cursor-pointer"
                              >
                                {cancellingCode === booking.bookingCode ? 'Đang hủy...' : 'Hủy vé'}
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. CINEMA PASSPORT */}
            {activeTab === 'passport' && passport && (
              <div className="space-y-8">
                {passport.stamps.length === 0 ? (
                  <CinemaEmptyState
                    title="Hộ chiếu điện ảnh chưa có dấu mộc"
                    description="Mỗi bộ phim bạn hoàn tất đặt vé tại UTE Cinema sẽ trở thành một dấu mộc kỷ niệm trong Cinema Passport."
                    action={
                      <Link
                        to="/movies"
                        className="inline-block px-5 py-2.5 rounded-xl bg-[#D71932] text-white text-xs font-semibold"
                      >
                        Khám phá phim ngay
                      </Link>
                    }
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="rounded-2xl bg-[#101014] border border-white/10 p-5 space-y-3">
                        <h3 className="text-sm font-bold text-[#F5F3EF]">Cụm rạp đã ghé thăm</h3>
                        <div className="space-y-2">
                          {passport.visitedCinemas.map((c) => (
                            <div
                              key={c.cinemaId}
                              className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-white/[0.03]"
                            >
                              <div>
                                <p className="font-semibold text-[#F5F3EF]">{c.cinemaName}</p>
                                <p className="text-[11px] text-[#71717A]">{c.city}</p>
                              </div>
                              <span className="font-mono-code text-amber-300 font-semibold">
                                {c.visitCount} lần
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#101014] border border-white/10 p-5 space-y-3">
                        <h3 className="text-sm font-bold text-[#F5F3EF]">Thể loại nổi bật</h3>
                        <div className="space-y-2.5">
                          {passport.favoriteGenres.map((g) => (
                            <div key={g.name} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-[#F5F3EF]">{g.name}</span>
                                <span className="font-mono-code text-[#A1A1AA]">{g.count} phim</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                                <div
                                  className="h-full bg-[#D71932] rounded-full"
                                  style={{
                                    width: `${Math.min(100, (g.count / Math.max(1, passport.totalStamps)) * 100)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-base font-bold">Bộ sưu tập dấu mộc phim ({passport.totalStamps})</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                        {passport.stamps.map((stamp, idx) => (
                          <div
                            key={`${stamp.bookingCode}-${idx}`}
                            className="rounded-2xl bg-[#101014] border border-white/10 p-3 flex flex-col gap-2.5"
                          >
                            <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#17171C]">
                              {stamp.moviePoster && (
                                <img
                                  src={stamp.moviePoster}
                                  alt={stamp.movieTitle}
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span
                                className={`absolute top-2 right-2 text-[10px] font-mono-code px-2 py-0.5 rounded-full border ${
                                  stamp.checkedIn
                                    ? 'bg-emerald-500/85 border-emerald-300 text-white'
                                    : 'bg-black/75 border-white/20 text-[#F5F3EF]'
                                }`}
                              >
                                {stamp.checkedIn ? 'Đã check-in' : 'Đã đặt'}
                              </span>
                            </div>
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-[#F5F3EF] truncate">{stamp.movieTitle}</p>
                              <p className="text-[11px] text-[#A1A1AA] truncate">{stamp.cinemaName}</p>
                              <p className="text-[11px] text-[#71717A] flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> {formatDateTime(stamp.showtimeStart)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 4. WATCHLIST */}
            {activeTab === 'watchlist' && (
              <div className="space-y-5">
                {watchlist.length === 0 ? (
                  <CinemaEmptyState
                    title="Danh sách muốn xem đang trống"
                    description="Nhấn biểu tượng trái tim trên bất kỳ bộ phim nào để lưu vào My Cinema."
                    action={
                      <Link
                        to="/movies"
                        className="inline-block px-5 py-2.5 rounded-xl bg-[#D71932] text-white text-xs font-semibold"
                      >
                        Khám phá kho phim
                      </Link>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {watchlist.map((m) => (
                      <div
                        key={m.movieId}
                        className="rounded-2xl bg-[#101014] border border-white/10 p-4 flex gap-4"
                      >
                        <Link
                          to={`/movies/${m.movieId}`}
                          className="w-24 aspect-[2/3] rounded-xl overflow-hidden bg-[#17171C] shrink-0"
                        >
                          {m.posterUrl && (
                            <img
                              src={m.posterUrl}
                              alt={m.title}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </Link>
                        <div className="flex flex-col justify-between min-w-0 flex-1">
                          <div>
                            <Link
                              to={`/movies/${m.movieId}`}
                              className="text-sm font-bold text-[#F5F3EF] hover:text-[#D71932] transition line-clamp-2"
                            >
                              {m.title}
                            </Link>
                            <p className="text-[11px] text-[#A1A1AA] mt-1 truncate">
                              {(m.genres || []).slice(0, 2).join(', ') || 'Điện ảnh'}
                            </p>
                            {m.durationMinutes && (
                              <p className="text-[11px] text-[#71717A] mt-0.5">{m.durationMinutes} phút</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 pt-3">
                            <Link
                              to={`/movies/${m.movieId}`}
                              className="px-3 py-1.5 rounded-lg bg-[#D71932] hover:bg-[#b8152b] text-[11px] font-semibold text-white"
                            >
                              Đặt vé
                            </Link>
                            {m.trailerUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPortal({
                                    movie: {
                                      id: m.movieId,
                                      title: m.title,
                                      posterUrl: m.posterUrl,
                                      trailerUrl: m.trailerUrl,
                                    },
                                    trailerUrl: m.trailerUrl,
                                  })
                                }
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#F5F3EF] cursor-pointer"
                                title="Xem trailer"
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveWatchlist(m.movieId)}
                              className="ml-auto p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[#A1A1AA] hover:text-rose-300 cursor-pointer"
                              title="Bỏ khỏi danh sách"
                            >
                              <Heart className="w-3.5 h-3.5 fill-current text-[#D71932]" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 5. CINEMA RECAP */}
            {activeTab === 'recap' && <CinemaRecapPresentation recap={recap} />}

            {/* 6. PROFILE & AVATAR S3 */}
            {activeTab === 'profile' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-4">
                  <DigitalMembershipCard
                    user={user}
                    stats={overview?.stats}
                    onEditAvatar={() => setAvatarModalOpen(true)}
                  />
                  <div className="rounded-2xl bg-[#101014] border border-white/10 p-5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#F5F3EF]">Ảnh đại diện Amazon S3</p>
                      <p className="text-[11px] text-[#71717A] mt-0.5">
                        Cắt vuông 1:1, tối đa 3MB (JPG, PNG, WebP)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAvatarModalOpen(true)}
                        className="px-3.5 py-2 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white cursor-pointer"
                      >
                        Đổi ảnh
                      </button>
                      {user.avatarUrl && (
                        <button
                          type="button"
                          onClick={handleAvatarDelete}
                          title="Gỡ ảnh đại diện"
                          className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-[#A1A1AA] hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveProfile}
                  className="lg:col-span-7 rounded-2xl bg-[#101014] border border-white/10 p-6 space-y-5"
                >
                  <div className="border-b border-white/8 pb-4">
                    <h3 className="text-lg font-bold text-[#F5F3EF]">Thông tin cá nhân</h3>
                    <p className="text-xs text-[#A1A1AA] mt-1">
                      Email tài khoản được cố định để bảo vệ lịch sử vé và xác thực OTP.
                    </p>
                  </div>

                  {profileNotice.text && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                        profileNotice.type === 'error'
                          ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                          : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                      }`}
                    >
                      {profileNotice.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{profileNotice.text}</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Email</label>
                      <input
                        type="email"
                        value={user.email || ''}
                        disabled
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090B]/60 border border-white/8 text-sm text-[#71717A] cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Họ và tên
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090B] border border-white/12 text-sm text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Số điện thoại
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09xx xxx xxx"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090B] border border-white/12 text-sm text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                    Lưu thay đổi
                  </button>
                </form>
              </div>
            )}

            {/* 7. ACCOUNT SECURITY */}
            {activeTab === 'security' && (
              <div className="space-y-6">
                <SecurePasswordJourney
                  user={user}
                  onSuccess={() => setSessionRefreshKey((k) => k + 1)}
                />
                <SessionManagerPanel refreshKey={sessionRefreshKey} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}

      <DigitalTicketUnfold
        booking={selectedTicketBooking}
        onClose={() => setSelectedTicketBooking(null)}
      />

      <AvatarCropModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        onUpload={handleAvatarUpload}
      />
    </motion.main>
  );
}
