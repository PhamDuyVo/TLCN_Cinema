import { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import axiosClient from '../../api/axiosClient';
import movieApi from '../../api/movieApi';
import showtimeApi from '../../api/showtimeApi';
import { useCinemaPortal } from '../../components/common/CinemaPortal';
import useAuth from '../../hooks/useAuth';
import { useWatchlist } from '../../context/WatchlistContext';
import { DEFAULT_POSTER_THEME, extractPosterTheme } from '../../utils/posterTheme';
import {
  TextMaskReveal,
  CINEMA_EASE,
} from '../../components/common/CinemaMotion';
import {
  CinemaErrorState,
  CinemaEmptyState,
} from '../../components/common/CinemaStates';
import { dataOf, errorMessage, safeUrl, serverTime, vietnamDate } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';
import {
  Play,
  Clock,
  Tag,
  Globe,
  MessageSquare,
  ShieldAlert,
  ChevronUp,
  ChevronDown,
  MapPin,
  Ticket,
  Film,
  Calendar,
  Heart,
} from 'lucide-react';

export default function MovieDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isWishlisted, toggleWatchlist } = useWatchlist();
  const location = useLocation();
  const { hash, state: navState } = location;
  const discoverySourceRef = useRef(navState?.discoveryPoster || null);
  const discoveryPlayedRef = useRef(false);
  const [retry, setRetry] = useState(0);
  const reduced = false;
  const { openPortal, status: portalStatus } = useCinemaPortal();

  const posterAnchorRef = useRef(null);
  const posterTiltRef = useRef(null);
  const showtimesSectionRef = useRef(null);

  useEffect(() => {
    if (hash === '#showtimes') {
      const timer = setTimeout(() => {
        showtimesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    return undefined;
  }, [id, hash]);

  const [posterTheme, setPosterTheme] = useState(DEFAULT_POSTER_THEME);
  const [posterError, setPosterError] = useState(false);
  const [scheduleFocused, setScheduleFocused] = useState(false);

  const dates7 = useMemo(() => {
    const list = [];
    const todayStr = vietnamDate();
    const base = new Date(todayStr + 'T12:00:00+07:00');
    const weekdayNames = [
      'Chủ nhật',
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
    ];

    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      list.push({
        dateStr: `${yyyy}-${mm}-${dd}`,
        dayMonth: `${dd}/${mm}`,
        weekday: i === 0 ? 'Hôm nay' : weekdayNames[d.getDay()],
        isToday: i === 0,
      });
    }
    return list;
  }, []);

  const [selectedDate, setSelectedDate] = useState(() => vietnamDate());
  const [selectedCity, setSelectedCity] = useState('');
  const [cinemaList, setCinemaList] = useState([]);
  const [descExpanded, setDescExpanded] = useState(false);
  const [openCinemas, setOpenCinemas] = useState({});

  useEffect(() => {
    let active = true;
    axiosClient
      .get('/cinemas')
      .then(dataOf)
      .then((data) => {
        if (active && Array.isArray(data)) setCinemaList(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [retry]);

  const [movie, setMovie] = useState(null);

  useEffect(() => {
    const src = discoverySourceRef.current;
    const el = posterAnchorRef.current;
    if (!movie || !src || !el || discoveryPlayedRef.current) return undefined;
    discoveryPlayedRef.current = true;

    const target = el.getBoundingClientRect();
    if (target.width < 10) return undefined;

    const dx = src.left + src.width / 2 - (target.left + target.width / 2);
    const dy = src.top + src.height / 2 - (target.top + target.height / 2);
    const sx = src.width / target.width;
    const sy = src.height / target.height;

    const duration = 880;
    const startTime = performance.now();
    let rafId = null;

    const step = (now) => {
      const raw = Math.min(1, (now - startTime) / duration);
      const eased = -(Math.cos(Math.PI * raw) - 1) / 2;
      const inv = 1 - eased;
      el.style.transformOrigin = 'center center';
      el.style.transform = `translate3d(${(dx * inv).toFixed(1)}px, ${(dy * inv).toFixed(1)}px, 0) scale(${(1 + (sx - 1) * inv).toFixed(4)}, ${(1 + (sy - 1) * inv).toFixed(4)})`;
      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        el.style.transform = '';
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (el) el.style.transform = '';
    };
  }, [movie]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setMovie(null);
    setError('');
    setPosterError(false);
    setPosterTheme(DEFAULT_POSTER_THEME);

    movieApi
      .getMovieById(id)
      .then(dataOf)
      .then((data) => {
        if (active) {
          setMovie(data);
          setError('');
          const realPoster = safeUrl(data?.posterUrl);
          if (realPoster) {
            extractPosterTheme(realPoster).then((t) => {
              if (active) setPosterTheme(t);
            });
          }
        }
      })
      .catch((e) => {
        if (active) {
          setMovie(null);
          setError(errorMessage(e));
        }
      });
    return () => {
      active = false;
    };
  }, [id, retry]);

  const [schedule, setSchedule] = useState({ movieId: null, shows: [] });
  const [now, setNow] = useState(Date.now);
  const [showError, setShowError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let running = false;
    setLoading(true);
    setShowError('');

    async function refresh() {
      if (running) return;
      running = true;
      try {
        const data = dataOf(await showtimeApi.getShowtimesByMovie(id));
        if (active) {
          setSchedule({ movieId: id, shows: data || [] });
          setShowError('');
          setNow(Date.now());
        }
      } catch (e) {
        if (active) setShowError(errorMessage(e));
      } finally {
        running = false;
        if (active) setLoading(false);
      }
    }

    refresh();
    const poll = setInterval(refresh, 60000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [id, retry]);

  const dayOf = (show) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(serverTime(show.startTime)));

  const formatShowTime = (startTime) =>
    new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(serverTime(startTime)));

  const formatReleaseDate = (dateStr) => {
    if (!dateStr) return 'Chưa cập nhật';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return `${weekdays[d.getDay()]}, ${dd}/${mm}/${d.getFullYear()}`;
    } catch {
      return dateStr;
    }
  };

  const ageInfo = useMemo(() => {
    const rating = movie?.ageRating?.toUpperCase();
    switch (rating) {
      case 'P':
        return {
          tag: 'P',
          badgeClass: 'bg-emerald-600/90 text-white',
          bannerText: 'P: Phim được phép phổ biến rộng rãi đến người xem ở mọi độ tuổi.',
        };
      case 'K':
        return {
          tag: 'K',
          badgeClass: 'bg-sky-600/90 text-white',
          bannerText: 'K: Dành cho người xem dưới 13 tuổi khi xem cùng cha, mẹ hoặc người giám hộ.',
        };
      case 'T13':
      case 'C13':
        return {
          tag: 'T13',
          badgeClass: 'bg-amber-600/90 text-white',
          bannerText: 'T13: Phim dành cho khán giả từ đủ 13 tuổi trở lên.',
        };
      case 'T16':
      case 'C16':
        return {
          tag: 'T16',
          badgeClass: 'bg-orange-600/90 text-white',
          bannerText: 'T16: Phim dành cho khán giả từ đủ 16 tuổi trở lên.',
        };
      case 'T18':
      case 'C18':
        return {
          tag: 'T18',
          badgeClass: 'bg-[#D71932] text-white',
          bannerText: 'T18: Phim dành cho khán giả từ đủ 18 tuổi trở lên.',
        };
      default:
        return {
          tag: rating || '',
          badgeClass: 'bg-zinc-700 text-white',
          bannerText: rating
            ? `${rating}: Phim áp dụng theo phân loại độ tuổi ${rating}.`
            : 'Phim dành cho khán giả đúng độ tuổi quy định.',
        };
    }
  }, [movie?.ageRating]);

  const cities = useMemo(() => {
    const set = new Set();
    cinemaList.forEach((c) => {
      if (c.city) set.add(c.city.trim());
    });
    schedule.shows.forEach((s) => {
      if (s.cinemaCity) set.add(s.cinemaCity.trim());
    });
    return Array.from(set).sort();
  }, [cinemaList, schedule.shows]);

  const upcomingShows = useMemo(() => {
    if (String(schedule.movieId) !== String(id)) return [];
    return (schedule.shows || []).filter((show) => {
      const isValid = !show.status || show.status.toLowerCase() === 'scheduled';
      const isFuture = serverTime(show.startTime) > now;
      return isValid && isFuture;
    });
  }, [schedule, id, now]);

  const groupedCinemas = useMemo(() => {
    const showsOnDate = upcomingShows.filter((s) => dayOf(s) === selectedDate);
    const cinemaMap = new Map();

    showsOnDate.forEach((show) => {
      const cinemaCity = show.cinemaCity || '';
      if (selectedCity && cinemaCity.toLowerCase() !== selectedCity.toLowerCase()) {
        return;
      }

      const cId = show.cinemaId;
      if (!cinemaMap.has(cId)) {
        cinemaMap.set(cId, {
          id: cId,
          name: show.cinemaName || `Cụm rạp #${cId}`,
          address: show.cinemaAddress || 'Đang cập nhật địa chỉ',
          city: cinemaCity,
          formats: new Map(),
        });
      }

      const cObj = cinemaMap.get(cId);
      const formatKey = show.screenType || 'Standard';
      if (!cObj.formats.has(formatKey)) cObj.formats.set(formatKey, []);
      cObj.formats.get(formatKey).push(show);
    });

    return Array.from(cinemaMap.values()).map((c) => ({
      ...c,
      formatGroups: Array.from(c.formats.entries()).map(([format, shows]) => ({
        format,
        shows: shows.sort((a, b) => serverTime(a.startTime) - serverTime(b.startTime)),
      })),
    }));
  }, [upcomingShows, selectedDate, selectedCity]);

  const toggleCinema = (cinemaId) => {
    setOpenCinemas((prev) => ({
      ...prev,
      [cinemaId]: prev[cinemaId] === false ? true : false,
    }));
  };

  // Interactive Perspective Tilt for Real Poster (disabled on touch & when portal is active)
  const handlePosterMouseMove = (e) => {
    if (reduced || portalStatus !== 'idle' || !posterTiltRef.current) return;
    if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
    const rect = posterTiltRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = -6 + (px - 0.5) * 8;
    const rx = 1.5 + (0.5 - py) * 6;
    posterTiltRef.current.style.transform = `perspective(1200px) rotateY(${ry.toFixed(
      2
    )}deg) rotateX(${rx.toFixed(2)}deg) translateZ(8px)`;
  };

  const handlePosterMouseLeave = () => {
    if (!posterTiltRef.current) return;
    posterTiltRef.current.style.transform =
      'perspective(1200px) rotateY(-6deg) rotateX(1.5deg) translateZ(0px)';
  };

  const handleEnterPortal = () => {
    if (!movie) return;
    openPortal({
      movie,
      sourceEl: posterAnchorRef.current,
      trailerUrl: movie.trailerUrl,
      theme: posterTheme,
    });
  };

  const handleScrollToSchedule = () => {
    setScheduleFocused(true);
    showtimesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => setScheduleFocused(false), 1600);
  };

  const realPosterUrl = !posterError ? safeUrl(movie?.posterUrl) : '';
  const isComingSoon = movie?.status?.toLowerCase() === 'coming_soon';

  return (
    <div className="min-h-screen text-[#F5F3EF] pb-24">
      {/* 1. CINEMATIC MOVIE SHOWCASE (Real Poster Only — Warm Graphite + Dynamic Poster Ambient Light) */}
      <section
        className="relative pt-24 md:pt-28 pb-16 border-b border-white/8 overflow-hidden"
        style={{
          background: `radial-gradient(ellipse 60% 70% at 74% 48%, ${posterTheme.ambient}, transparent 68%), radial-gradient(ellipse 45% 50% at 15% 20%, ${posterTheme.ambientSoft}, transparent 70%), linear-gradient(180deg, #151418 0%, #101014 60%, #09090b 100%)`,
        }}
      >
        {/* Background Geometric Architectural Planes (Synced with Cinema Portal depth) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            transform: 'scale(calc(1 + var(--cinema-portal-p, 0) * 0.08))',
            opacity: 'calc(1 - var(--cinema-portal-p, 0) * 0.6)',
          }}
        >
          <div
            className="absolute -right-24 top-0 bottom-0 w-[46%] border-l border-white/[0.06] -skew-x-12"
            style={{ background: `linear-gradient(180deg, ${posterTheme.ambientSoft}, transparent)` }}
          />
          <div className="absolute left-[8%] top-24 w-64 h-64 rounded-full border border-white/[0.04]" />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
          <nav
            aria-label="Đường dẫn"
            className="text-xs text-[#A1A1AA] mb-8 flex items-center gap-2"
            style={{
              opacity: 'calc(1 - var(--cinema-portal-p, 0) * 1.4)',
            }}
          >
            <Link to="/" className="hover:text-[#F5F3EF] transition">Trang chủ</Link>
            <span>/</span>
            <Link to="/movies" className="hover:text-[#F5F3EF] transition">Phim</Link>
            <span>/</span>
            <span className="text-[#F5F3EF] truncate">{movie?.title || 'Chi tiết phim'}</span>
          </nav>

          {error && <CinemaErrorState message={error} onRetry={() => setRetry((v) => v + 1)} />}

          {!movie && !error && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center animate-pulse">
              <div className="lg:col-span-7 space-y-5 order-2 lg:order-1">
                <div className="h-5 w-32 bg-white/10 rounded" />
                <div className="h-12 w-4/5 bg-white/10 rounded-lg" />
                <div className="h-24 w-full bg-white/10 rounded-xl" />
              </div>
              <div className="lg:col-span-5 flex justify-center order-1 lg:order-2">
                <div className="w-64 sm:w-72 aspect-[2/3] rounded-2xl bg-white/10" />
              </div>
            </div>
          )}

          {movie && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* LEFT COLUMN: Editorial Information Hierarchy (Slides left when Cinema Portal activates) */}
              <div
                className="lg:col-span-7 space-y-6 order-2 lg:order-1 will-change-transform"
                style={{
                  transform:
                    'translate3d(calc(var(--cinema-portal-p, 0) * -68px), 0, 0) scale(calc(1 - var(--cinema-portal-p, 0) * 0.04))',
                  opacity: 'calc(1 - var(--cinema-portal-p, 0) * 1.5)',
                }}
              >
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/8 text-[#F5F3EF] font-medium">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: posterTheme.accent }}
                    />
                    {isComingSoon ? 'Sắp chiếu' : 'Đang chiếu'}
                  </span>
                  {ageInfo.tag && (
                    <span className={`px-2.5 py-1 rounded text-[11px] font-semibold ${ageInfo.badgeClass}`}>
                      {ageInfo.tag}
                    </span>
                  )}
                  {movie.durationMinutes && (
                    <span className="inline-flex items-center gap-1 font-mono-code text-[#A1A1AA]">
                      <Clock className="w-3.5 h-3.5" />
                      {movie.durationMinutes} phút
                    </span>
                  )}
                </div>

                <TextMaskReveal>
                  <h1 className="text-3xl sm:text-5xl font-bold text-[#F5F3EF] tracking-tight leading-[1.1]">
                    {movie.title}
                  </h1>
                </TextMaskReveal>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="w-4 h-4" style={{ color: posterTheme.accent }} />
                    {movie.genres?.length ? movie.genres.join(', ') : 'Đang cập nhật'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" style={{ color: posterTheme.accent }} />
                    {formatReleaseDate(movie.releaseDate)}
                  </span>
                  {movie.country && (
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="w-4 h-4" style={{ color: posterTheme.accent }} />
                      {movie.country}
                    </span>
                  )}
                </div>

                <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed max-w-2xl line-clamp-3">
                  {movie.description || 'Thông tin nội dung phim đang được cập nhật.'}
                </p>

                {/* Primary Actions: Đặt vé & Xem trailer (Cinema Portal) */}
                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={handleScrollToSchedule}
                    className="px-6 py-3 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>Đặt vé</span>
                  </button>

                  {movie.trailerUrl && (
                    <button
                      type="button"
                      onClick={handleEnterPortal}
                      className="px-5 py-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/14 text-[#F5F3EF] text-xs sm:text-sm font-medium inline-flex items-center gap-2.5 transition active:scale-[0.98] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" style={{ color: posterTheme.accent }} />
                      <span>Xem trailer</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        navigate('/login');
                        return;
                      }
                      toggleWatchlist(movie.id).catch(() => {});
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isWishlisted(movie.id)
                        ? 'bg-[#D71932]/20 border-[#D71932]/50 text-[#F5F3EF]'
                        : 'bg-white/5 hover:bg-white/10 border-white/12 text-[#A1A1AA] hover:text-[#F5F3EF]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted(movie.id) ? 'fill-current text-[#D71932]' : ''}`} />
                    <span>{isWishlisted(movie.id) ? 'Đã lưu' : 'Muốn xem'}</span>
                  </button>
                </div>

                {/* Age Notice */}
                <p className="text-xs text-[#71717A] flex items-center gap-2 pt-1">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" style={{ color: posterTheme.accent }} />
                  <span>{ageInfo.bannerText}</span>
                </p>
              </div>

              {/* RIGHT COLUMN: Real Poster Visual Anchor in Spatial Perspective */}
              <div className="lg:col-span-5 flex justify-center lg:justify-end order-1 lg:order-2">
                <motion.div
                  initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.65, ease: CINEMA_EASE }}
                  className="relative"
                >
                  {/* Ambient Light Halo Behind Poster */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-8 rounded-full blur-3xl opacity-75"
                    style={{ backgroundColor: posterTheme.ambient }}
                  />

                  <div
                    ref={posterTiltRef}
                    onMouseMove={handlePosterMouseMove}
                    onMouseLeave={handlePosterMouseLeave}
                    style={{
                      transform: reduced
                        ? 'none'
                        : 'perspective(1200px) rotateY(-6deg) rotateX(1.5deg)',
                      transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className="relative will-change-transform"
                  >
                    <div
                      ref={posterAnchorRef}
                      onClick={movie.trailerUrl ? handleEnterPortal : undefined}
                      className={`relative w-64 sm:w-72 md:w-80 aspect-[2/3] rounded-2xl overflow-hidden bg-[#141316] border border-white/12 ${
                        movie.trailerUrl ? 'cursor-pointer group' : ''
                      }`}
                      style={{
                        boxShadow: `0 28px 64px ${posterTheme.shadow}`,
                      }}
                    >
                      {realPosterUrl ? (
                        <img
                          src={realPosterUrl}
                          alt={movie.title}
                          onError={() => setPosterError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-[#71717A] gap-2">
                          <Film className="w-10 h-10 opacity-40" />
                          <span className="text-xs">Chưa có poster</span>
                        </div>
                      )}

                      {/* Subtle Integrated Play Trigger on Poster */}
                      {movie.trailerUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEnterPortal();
                          }}
                          aria-label={`Phát trailer ${movie.title}`}
                          className="absolute bottom-4 right-4 w-12 h-12 rounded-full bg-[#09090B]/80 hover:bg-[#D71932] border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-all duration-300 group-hover:scale-105 cursor-pointer shadow-xl"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. EDITORIAL DETAILS & SHOWTIMES */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-14 space-y-16">
        {movie && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-12 border-b border-white/8">
            <div className="lg:col-span-7 space-y-3">
              <h2 className="text-sm font-semibold text-[#F5F3EF] tracking-wide">
                Nội dung phim
              </h2>
              <p
                className={`text-[#A1A1AA] text-sm sm:text-base leading-relaxed ${
                  !descExpanded ? 'line-clamp-5' : ''
                }`}
              >
                {movie.description || 'Nội dung phim đang được cập nhật.'}
              </p>
              {movie.description && movie.description.length > 220 && (
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="text-[#D71932] hover:underline text-xs font-medium cursor-pointer"
                >
                  {descExpanded ? 'Thu gọn' : 'Xem thêm'}
                </button>
              )}
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 text-sm border-t lg:border-t-0 lg:border-l border-white/8 pt-6 lg:pt-0 lg:pl-10">
              <div>
                <span className="block text-xs text-[#71717A] mb-1">Đạo diễn</span>
                <span className="font-medium text-[#F5F3EF]">{movie.director || 'Chưa cập nhật'}</span>
              </div>
              <div>
                <span className="block text-xs text-[#71717A] mb-1">Diễn viên</span>
                <span className="font-medium text-[#F5F3EF] leading-relaxed">{movie.cast || 'Chưa cập nhật'}</span>
              </div>
              <div>
                <span className="block text-xs text-[#71717A] mb-1">Ngôn ngữ</span>
                <span className="font-medium text-[#F5F3EF] inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#71717A]" />
                  {movie.language || 'Phụ đề tiếng Việt'}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Showtimes Section */}
        <section
          ref={showtimesSectionRef}
          id="showtime-section"
          className={`scroll-mt-24 transition-all duration-500 rounded-2xl ${
            scheduleFocused ? 'ring-1 ring-[#D71932]/60 p-4 -m-4 bg-[#101014]/40' : ''
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mb-1">
                Đặt vé trực tuyến
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
                Lịch chiếu theo rạp
              </h2>
            </div>

            <select
              aria-label="Lọc theo khu vực"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="bg-[#17171C] border border-white/12 hover:border-white/25 text-[#F5F3EF] text-xs font-medium px-4 py-2.5 rounded-xl cursor-pointer focus:outline-none focus:border-[#D71932] transition w-full sm:w-56"
            >
              <option value="" className="bg-[#17171C]">Tất cả khu vực</option>
              {cities.map((c) => (
                <option key={c} value={c} className="bg-[#17171C]">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div
            className="flex items-center gap-2.5 overflow-x-auto pb-3 ute-no-scrollbar"
            aria-label="Lịch chiếu theo ngày"
          >
            {dates7.map((d) => {
              const isSelected = selectedDate === d.dateStr;
              return (
                <button
                  key={d.dateStr}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDate(d.dateStr)}
                  className={`relative shrink-0 min-w-[100px] py-3 px-4 rounded-xl border text-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#D71932] text-white'
                      : 'bg-[#101014] border-white/8 hover:border-white/20 text-[#A1A1AA] hover:text-[#F5F3EF]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="detail-date-pill"
                      transition={{ duration: 0.28, ease: CINEMA_EASE }}
                      className="absolute inset-0 bg-[#D71932] rounded-[11px]"
                    />
                  )}
                  <span className="relative z-10 block text-base font-bold font-mono-code">
                    {d.dayMonth}
                  </span>
                  <span className="relative z-10 block text-[11px] mt-0.5 opacity-90">
                    {d.weekday}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            {loading ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-28 rounded-2xl bg-[#101014] border border-white/8" />
                <div className="h-28 rounded-2xl bg-[#101014] border border-white/8" />
              </div>
            ) : showError ? (
              <CinemaErrorState message={showError} onRetry={() => setRetry((v) => v + 1)} />
            ) : !groupedCinemas.length ? (
              <CinemaEmptyState
                title={`Chưa có suất chiếu trong ngày ${selectedDate.slice(8)}/${selectedDate.slice(5, 7)}`}
                description={
                  selectedCity
                    ? `Không có suất chiếu khả dụng tại khu vực ${selectedCity}. Vui lòng chọn ngày khác hoặc tất cả khu vực.`
                    : 'Vui lòng chọn ngày khác trên thanh lịch chiếu.'
                }
              />
            ) : (
              <div className="space-y-4">
                {groupedCinemas.map((cinema) => {
                  const isExpanded = openCinemas[cinema.id] !== false;
                  return (
                    <div
                      key={cinema.id}
                      className="bg-[#101014] border border-white/10 rounded-2xl overflow-hidden transition-colors hover:border-white/18"
                    >
                      <div
                        onClick={() => toggleCinema(cinema.id)}
                        className="p-5 flex items-start justify-between gap-4 cursor-pointer select-none"
                      >
                        <div>
                          <h3 className="text-base sm:text-lg font-semibold text-[#F5F3EF] flex flex-wrap items-center gap-2">
                            <MapPin className="w-4 h-4 text-[#D71932] shrink-0" />
                            <span>{cinema.name}</span>
                            {cinema.city && (
                              <span className="text-xs font-normal text-[#A1A1AA]">· {cinema.city}</span>
                            )}
                          </h3>
                          <p className="text-xs text-[#71717A] mt-1 pl-6">{cinema.address}</p>
                        </div>
                        <button
                          type="button"
                          className="text-[#A1A1AA] hover:text-[#F5F3EF] p-1"
                          aria-label={isExpanded ? 'Thu gọn' : 'Mở rộng'}
                        >
                          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </button>
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: CINEMA_EASE }}
                            className="overflow-hidden border-t border-white/8"
                          >
                            <div className="px-5 pb-5 pt-3 space-y-4">
                              {cinema.formatGroups.map((group) => (
                                <div key={group.format}>
                                  <span className="text-[11px] font-mono-code uppercase tracking-wider text-[#71717A] block mb-2.5">
                                    {group.format || 'Standard'}
                                  </span>
                                  <div className="flex flex-wrap gap-2.5">
                                    {group.shows.map((show) => (
                                      <Link
                                        key={show.id}
                                        to={`/booking/${show.id}`}
                                        className="group bg-[#17171C] hover:bg-[#D71932] border border-white/10 hover:border-[#D71932] rounded-xl px-4 py-2.5 min-w-[88px] text-center transition"
                                      >
                                        <span className="block font-mono-code font-semibold text-sm text-[#F5F3EF] group-hover:text-white">
                                          {formatShowTime(show.startTime)}
                                        </span>
                                        {show.basePrice && (
                                          <span className="block text-[10px] text-[#A1A1AA] group-hover:text-white/90 mt-0.5">
                                            {formatCurrency(show.basePrice)}
                                          </span>
                                        )}
                                      </Link>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
