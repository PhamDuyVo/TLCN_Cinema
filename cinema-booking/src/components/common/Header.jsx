import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import useAuth from '../../hooks/useAuth';
import axiosClient from '../../api/axiosClient';
import { dataOf } from '../../utils/booking';
import { CINEMA_EASE } from './CinemaMotion';
import { MOTION_SPRING } from '../../utils/motionTokens';
import {
  Ticket,
  User,
  LogOut,
  Search,
  Menu,
  X,
  ChevronDown,
  MapPin,
} from 'lucide-react';

export const Header = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [cinemas, setCinemas] = useState([]);
  const [selectedCinema, setSelectedCinema] = useState('');

  const searchInputRef = useRef(null);
  const userMenuRef = useRef(null);

  const isHeroPage = location.pathname === '/' || /^\/movies\/\d+/.test(location.pathname);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    axiosClient
      .get('/cinemas')
      .then(dataOf)
      .then((data) => {
        if (active && Array.isArray(data)) setCinemas(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setUserMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/movies?q=${encodeURIComponent(q)}` : '/movies');
  };

  const navLinks = [
    { name: 'Phim', path: '/movies' },
    { name: 'Lịch chiếu', path: '/showtimes' },
    { name: 'Cụm rạp', path: '/cinemas' },
    { name: 'Ưu đãi', path: '/promotions' },
  ];

  const headerSurface =
    !scrolled && isHeroPage && !mobileMenuOpen && !searchOpen
      ? 'bg-gradient-to-b from-[#09090B]/85 via-[#09090B]/40 to-transparent border-transparent'
      : 'bg-[#09090B]/88 backdrop-blur-xl border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.45)]';

  return (
    <header
      style={{
        transform: 'translate3d(0, calc(var(--cinema-portal-p, 0) * -105%), 0)',
        opacity: 'calc(1 - var(--cinema-portal-p, 0) * 1.1)',
      }}
      className={`${
        isHeroPage ? 'fixed' : 'sticky'
      } top-0 left-0 right-0 z-50 border-b transition-colors duration-300 will-change-transform ${headerSurface}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-[72px] flex items-center justify-between gap-4">
        {/* Left: Editorial UTE Cinema Brand Mark */}
        <Link to="/" className="flex items-center gap-3 shrink-0 group focus:outline-none">
          <svg
            viewBox="0 0 32 32"
            className="w-8 h-8 text-[#D71932] transition-transform duration-300 group-hover:scale-105"
            fill="none"
            aria-hidden="true"
          >
            <rect x="2" y="5" width="28" height="22" rx="4" stroke="currentColor" strokeWidth="1.75" />
            <path d="M8 5V27M24 5V27" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.45" />
            <path d="M13.5 11.5L21 16L13.5 20.5V11.5Z" fill="currentColor" />
          </svg>
          <div className="flex flex-col leading-none">
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#F5F3EF]">
              UTE Cinema
            </span>
            <span className="text-[10px] tracking-[0.2em] text-[#A1A1AA] uppercase mt-0.5 hidden sm:block">
              Theater &amp; IMAX
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <LayoutGroup id="ute-header-nav">
          <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const isActive =
                location.pathname === link.path ||
                (link.path === '/movies' && location.pathname.startsWith('/movies/'));
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`relative px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                    isActive ? 'text-[#F5F3EF]' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                  }`}
                >
                  <span>{link.name}</span>
                  {isActive && (
                    <motion.span
                      layoutId="ute-nav-underline"
                      transition={MOTION_SPRING.nav}
                      className="absolute left-4 right-4 bottom-0.5 h-[2px] bg-[#D71932] rounded-full"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>

        {/* Right: Search, Cinema Switcher, Account & Primary CTA */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Expandable Search */}
          <div className="hidden md:flex items-center">
            <AnimatePresence initial={false}>
              {searchOpen ? (
                <motion.form
                  key="search-form"
                  initial={{ width: 38, opacity: 0 }}
                  animate={{ width: 220, opacity: 1 }}
                  exit={{ width: 38, opacity: 0 }}
                  transition={{ duration: 0.25, ease: CINEMA_EASE }}
                  onSubmit={handleSearchSubmit}
                  className="relative flex items-center overflow-hidden"
                >
                  <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm phim, đạo diễn..."
                    className="w-full bg-[#17171C] border border-white/15 focus:border-[#D71932] rounded-lg pl-9 pr-8 py-1.5 text-xs text-[#F5F3EF] placeholder-[#71717A] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Đóng tìm kiếm"
                    className="absolute right-2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.form>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Tìm kiếm phim"
                  className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5 transition cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}
            </AnimatePresence>
          </div>

          {/* Account Menu */}
          {user ? (
            <div className="relative hidden sm:block" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-expanded={userMenuOpen}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F5F3EF] transition cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-[#D71932]/20 text-[#D71932] flex items-center justify-center font-semibold text-[11px] overflow-hidden border border-white/15">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.full_name || user.email}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (user.full_name || user.email || 'U').charAt(0).toUpperCase()
                  )}
                </span>
                <span className="max-w-[110px] truncate">{user.full_name || user.email}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#A1A1AA] transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: CINEMA_EASE }}
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-[#17171C] border border-white/12 shadow-2xl py-1.5 z-50"
                  >
                    <div className="px-3.5 py-2 border-b border-white/8">
                      <p className="text-xs font-semibold text-[#F5F3EF] truncate">{user.full_name}</p>
                      <p className="text-[11px] text-[#71717A] truncate">{user.email}</p>
                    </div>
                    <Link
                      to="/my-cinema"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#F5F3EF] hover:bg-white/5 transition font-medium"
                    >
                      <User className="w-3.5 h-3.5 text-[#D71932]" /> Không gian My Cinema
                    </Link>
                    <Link
                      to="/my-tickets"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#F5F3EF] hover:bg-white/5 transition"
                    >
                      <Ticket className="w-3.5 h-3.5 text-amber-400" /> Ví vé điện tử
                    </Link>
                    <Link
                      to="/my-cinema?tab=security"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5 transition"
                    >
                      <User className="w-3.5 h-3.5 text-[#A1A1AA]" /> Bảo mật & Phiên đăng nhập
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/admin"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-3.5 py-2 text-xs text-[#D71932] hover:bg-white/5 font-medium"
                      >
                        Quản trị hệ thống
                      </Link>
                    )}
                    {user.role === 'staff' && (
                      <Link
                        to="/staff/pos"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-3.5 py-2 text-xs text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5"
                      >
                        Bán vé POS
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5 border-t border-white/8 mt-1 pt-2 transition cursor-pointer text-left"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Đăng xuất
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/login?mode=login"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF] hover:bg-white/5 transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>Đăng nhập</span>
            </Link>
          )}

          {/* Primary Booking CTA */}
          <Link
            to="/showtimes"
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold tracking-wide transition active:scale-[0.98]"
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Đặt vé</span>
          </Link>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg bg-white/5 border border-white/10 text-[#F5F3EF] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: CINEMA_EASE }}
            className="lg:hidden overflow-hidden bg-[#09090B]/95 backdrop-blur-xl border-b border-white/10"
          >
            <div className="px-4 py-4 space-y-4">
              {/* Mobile Search */}
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm phim, đạo diễn..."
                  className="w-full bg-[#17171C] border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#F5F3EF] placeholder-[#71717A] outline-none focus:border-[#D71932]"
                />
              </form>

              <nav className="grid grid-cols-2 gap-2">
                {navLinks.map((link) => {
                  const isActive = location.pathname === link.path;
                  return (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? 'bg-[#D71932]/15 text-[#F5F3EF] border border-[#D71932]/40'
                          : 'bg-[#17171C] text-[#A1A1AA] hover:text-[#F5F3EF]'
                      }`}
                    >
                      {link.name}
                    </Link>
                  );
                })}
              </nav>

              {cinemas.length > 0 && (
                <div className="flex items-center gap-2 bg-[#17171C] border border-white/10 rounded-lg px-3 py-2">
                  <MapPin className="w-4 h-4 text-[#D71932] shrink-0" />
                  <select
                    value={selectedCinema}
                    onChange={(e) => {
                      setSelectedCinema(e.target.value);
                      setMobileMenuOpen(false);
                      navigate('/showtimes?mode=cinema');
                    }}
                    className="w-full bg-transparent text-xs text-[#F5F3EF] outline-none"
                  >
                    <option value="" className="bg-[#17171C]">Chọn rạp gần bạn</option>
                    {cinemas.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#17171C]">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                {user ? (
                  <div className="flex items-center gap-3 text-xs">
                    <Link
                      to="/my-cinema"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-[#F5F3EF] font-medium"
                    >
                      My Cinema
                    </Link>
                    <Link
                      to="/my-tickets"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-[#A1A1AA]"
                    >
                      Vé của tôi
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        logout();
                      }}
                      className="text-[#D71932]"
                    >
                      Đăng xuất
                    </button>
                  </div>
                ) : (
                  <Link
                    to="/login?mode=login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-sm font-medium text-[#F5F3EF]"
                  >
                    Đăng nhập / Đăng ký
                  </Link>
                )}

                <Link
                  to="/showtimes"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#D71932] text-white text-xs font-semibold"
                >
                  Đặt vé ngay
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
