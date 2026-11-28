import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import MovieCard from '../../components/movie/MovieCard';
import QuickBookingBar from '../../components/booking/QuickBookingBar';
import { useCinemaPortal } from '../../components/common/CinemaPortal';
import {
  CinemaReveal,
  TextMaskReveal,
  StaggerGroup,
  StaggerItem,
  CINEMA_EASE,
} from '../../components/common/CinemaMotion';
import {
  CinemaErrorState,
  CinemaEmptyState,
  MovieGridSkeleton,
} from '../../components/common/CinemaStates';
import movieApi from '../../api/movieApi';
import { dataOf, errorMessage, safeUrl } from '../../utils/booking';
import { formatDate } from '../../utils/format';
import {
  Ticket,
  Play,
  Pause,
  ChevronRight,
  ChevronLeft,
  Clock,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';

export default function HomePage() {
  const navigate = useNavigate();
  const reduced = false;
  const heroRef = useRef(null);

  const [nowShowingMovies, setNowShowingMovies] = useState([]);
  const [comingSoonMovies, setComingSoonMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const { openPortal, status: portalStatus } = useCinemaPortal();

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroBgY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const heroTextOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.25]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    Promise.all([
      movieApi.getAllMovies('now_showing').then(dataOf),
      movieApi.getAllMovies('coming_soon').then(dataOf),
    ])
      .then(([nowShowing, comingSoon]) => {
        if (active) {
          setNowShowingMovies(nowShowing || []);
          setComingSoonMovies(comingSoon || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(errorMessage(err));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [retry]);

  const bannerMovies =
    nowShowingMovies.length > 0
      ? nowShowingMovies.slice(0, 4)
      : comingSoonMovies.slice(0, 4);

  const featured = bannerMovies[currentSlide] ||
    bannerMovies[0] || {
      id: null,
      title: 'Trải nghiệm điện ảnh đích thực tại UTE Cinema',
      description:
        'Hệ thống rạp chiếu hiện đại với công nghệ hình ảnh Laser, âm thanh Dolby Atmos và tính năng chọn ghế 3D trực quan.',
      bannerUrl: '/images/cinema-hall-editorial.jpg',
    };

  useEffect(() => {
    if (bannerMovies.length <= 1 || heroPaused || reduced || portalStatus !== 'idle') return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % bannerMovies.length);
    }, 7500);
    return () => clearInterval(interval);
  }, [bannerMovies.length, heroPaused, reduced, portalStatus]);

  const handleWatchTrailer = (url, title, sourceEl, movie) => {
    openPortal({
      movie: movie || featured,
      trailerUrl: url,
      sourceEl,
    });
  };

  const heroImageSrc =
    safeUrl(featured.bannerUrl || featured.posterUrl) || '/images/cinema-hall-editorial.jpg';

  return (
    <div className="w-full pb-24 text-[#F5F3EF]">
      {/* 1. CINEMATIC HERO STAGE */}
      <section
        ref={heroRef}
        className="relative w-full h-[76vh] min-h-[520px] max-h-[760px] bg-[#09090B] overflow-hidden border-b border-white/8"
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={featured.id || 'fallback-hero'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: CINEMA_EASE }}
            style={reduced ? undefined : { y: heroBgY }}
            className="absolute inset-0 will-change-transform"
          >
            <img
              src={heroImageSrc}
              alt={featured.title}
              className="w-full h-full object-cover opacity-85 ute-ken-burns"
            />
          </motion.div>
        </AnimatePresence>

        {/* Cinematic Multi-layer Scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#17181B] via-[#17181B]/25 to-[#17181B]/10 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#17181B]/90 via-[#17181B]/50 to-transparent pointer-events-none" />

        {/* Hero Content */}
        <motion.div
          style={reduced ? undefined : { opacity: heroTextOpacity }}
          className="relative z-10 h-full max-w-7xl mx-auto px-4 sm:px-6 flex flex-col justify-end pb-16 md:pb-20"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A1A1AA] mb-3">
                <span className="inline-flex items-center gap-1.5 text-[#F5F3EF] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D71932]" />
                  Đang công chiếu
                </span>
                {featured.ageRating && (
                  <>
                    <span>·</span>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[#F5F3EF] font-mono-code text-[11px]">
                      {featured.ageRating}
                    </span>
                  </>
                )}
                {featured.durationMinutes && (
                  <>
                    <span>·</span>
                    <span className="font-mono-code text-[11px]">{featured.durationMinutes} phút</span>
                  </>
                )}
              </div>

              <TextMaskReveal key={`title-${featured.id || 'default'}`}>
                <h1 className="text-3xl sm:text-4xl lg:text-[48px] font-bold text-[#F5F3EF] tracking-tight leading-[1.12] break-words">
                  {featured.title}
                </h1>
              </TextMaskReveal>

              <p className="text-[#A1A1AA] text-sm sm:text-base mt-3.5 line-clamp-2 max-w-xl leading-relaxed">
                {featured.description ||
                  'Khám phá trải nghiệm điện ảnh chuẩn quốc tế với hệ thống phòng chiếu hiện đại và đặt ghế 3D trực quan.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={() =>
                    navigate(featured.id ? `/movies/${featured.id}` : '/showtimes')
                  }
                  className="bg-[#D71932] hover:bg-[#E52840] text-white px-6 py-3 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Đặt vé ngay</span>
                </button>

                {featured.trailerUrl && (
                  <button
                    type="button"
                    onClick={() => handleWatchTrailer(featured.trailerUrl, featured.title)}
                    className="bg-white/8 hover:bg-white/15 text-[#F5F3EF] border border-white/15 px-5 py-3 rounded-xl font-medium text-xs sm:text-sm inline-flex items-center gap-2 transition cursor-pointer backdrop-blur-md"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[#D71932]" />
                    <span>Xem trailer</span>
                  </button>
                )}
              </div>
            </div>

            {/* Subtle Editorial Slider Controls */}
            {bannerMovies.length > 1 && (
              <div className="flex items-center gap-4 self-start md:self-end">
                <span className="font-mono-code text-xs text-[#A1A1AA]">
                  0{currentSlide + 1} / 0{bannerMovies.length}
                </span>
                <div className="flex items-center gap-1.5">
                  {bannerMovies.map((m, idx) => (
                    <button
                      key={m.id || idx}
                      type="button"
                      onClick={() => setCurrentSlide(idx)}
                      aria-label={`Chọn phim ${idx + 1}`}
                      className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                        currentSlide === idx ? 'w-8 bg-[#D71932]' : 'w-3 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHeroPaused(value => !value)}
                    aria-label={heroPaused ? 'Tiếp tục tự động chuyển phim' : 'Tạm dừng tự động chuyển phim'}
                    aria-pressed={heroPaused}
                    className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-[#F5F3EF] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#D6A35D]"
                  >
                    {heroPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentSlide((prev) => (prev === 0 ? bannerMovies.length - 1 : prev - 1))
                    }
                    className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-[#F5F3EF] flex items-center justify-center transition cursor-pointer"
                    aria-label="Phim trước"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentSlide((prev) => (prev + 1) % bannerMovies.length)}
                    className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-[#F5F3EF] flex items-center justify-center transition cursor-pointer"
                    aria-label="Phim tiếp theo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </section>

      {/* 2. QUICK BOOKING STRIP */}
      <QuickBookingBar />

      {/* 3. MOVIE SHOWCASE (NOW SHOWING + COMING SOON BELOW) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-16 space-y-20">
        {/* SECTION A: PHIM ĐANG CHIẾU */}
        <section aria-labelledby="now-showing-heading">
          <CinemaReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-white/8">
            <div>
              <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#A1A1AA] mb-1.5">
                Lịch chiếu tuần này
              </p>
              <h2
                id="now-showing-heading"
                className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight"
              >
                Phim đang chiếu
              </h2>
            </div>
            <Link
              to="/movies"
              className="text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF] inline-flex items-center gap-1 transition"
            >
              <span>Xem tất cả phim</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </CinemaReveal>

          {loading ? (
            <MovieGridSkeleton count={4} />
          ) : error ? (
            <CinemaErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
          ) : nowShowingMovies.length === 0 ? (
            <CinemaEmptyState
              title="Hiện chưa có phim đang chiếu"
              description="Lịch chiếu mới sẽ sớm được cập nhật tại hệ thống rạp UTE Cinema."
              ctaLabel="Xem cụm rạp"
              ctaTo="/cinemas"
            />
          ) : nowShowingMovies.length <= 2 ? (
            /* Adaptive Editorial Split when 1-2 movies exist so there is no empty trailing grid */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {nowShowingMovies.map((movie) => (
                <div
                  key={movie.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-5 p-4 rounded-2xl bg-[#101014] border border-white/8 items-center"
                >
                  <div className="sm:col-span-5">
                    <MovieCard movie={movie} onWatchTrailer={handleWatchTrailer} variant="compact" />
                  </div>
                  <div className="sm:col-span-7 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                      {movie.genres?.length > 0 && <span>{movie.genres.slice(0, 2).join(', ')}</span>}
                    </div>
                    <h3 className="text-lg font-semibold text-[#F5F3EF]">{movie.title}</h3>
                    <p className="text-xs text-[#A1A1AA] line-clamp-3 leading-relaxed">
                      {movie.description || 'Đặt vé trực tuyến và chọn ghế 3D theo thời gian thực.'}
                    </p>
                    <div className="pt-2 flex flex-wrap gap-2.5">
                      <Link
                        to={`/movies/${movie.id}`}
                        className="px-4 py-2 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <Ticket className="w-3.5 h-3.5" /> Chọn suất chiếu
                      </Link>
                      {movie.trailerUrl && (
                        <button
                          type="button"
                          onClick={() => handleWatchTrailer(movie.trailerUrl, movie.title)}
                          className="px-4 py-2 rounded-lg bg-[#17171C] hover:bg-[#1E1E25] border border-white/10 text-xs font-medium text-[#F5F3EF] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" /> Trailer
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <StaggerGroup
              className={`grid gap-5 sm:gap-6 ${
                nowShowingMovies.length === 3
                  ? 'grid-cols-2 sm:grid-cols-3'
                  : nowShowingMovies.length === 4
                  ? 'grid-cols-2 md:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
              }`}
            >
              {nowShowingMovies.map((movie) => (
                <StaggerItem key={movie.id}>
                  <MovieCard movie={movie} onWatchTrailer={handleWatchTrailer} />
                </StaggerItem>
              ))}
            </StaggerGroup>
          )}
        </section>

        {/* SECTION B: PHIM SẮP CHIẾU (Directly below Now Showing) */}
        <section aria-labelledby="coming-soon-heading">
          <CinemaReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-white/8">
            <div>
              <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#A1A1AA] mb-1.5">
                Sắp ra mắt tại rạp
              </p>
              <h2
                id="coming-soon-heading"
                className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight"
              >
                Phim sắp chiếu
              </h2>
            </div>
            <Link
              to="/movies"
              className="text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF] inline-flex items-center gap-1 transition"
            >
              <span>Lịch phát hành</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </CinemaReveal>

          {loading ? (
            <MovieGridSkeleton count={3} />
          ) : comingSoonMovies.length === 0 ? (
            <CinemaEmptyState
              title="Hiện chưa có phim sắp chiếu"
              description="Các tựa phim mới sắp khởi chiếu sẽ được cập nhật liên tục tại đây."
            />
          ) : comingSoonMovies.length <= 2 ? (
            /* Editorial Spotlight Layout when 1-2 coming soon titles exist */
            <CinemaReveal>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {comingSoonMovies.map((movie) => (
                  <div
                    key={movie.id}
                    className={`${
                      comingSoonMovies.length === 1 ? 'lg:col-span-12' : 'lg:col-span-6'
                    } rounded-2xl bg-[#101014] border border-white/8 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center`}
                  >
                    <div className={comingSoonMovies.length === 1 ? 'sm:col-span-4 md:col-span-3' : 'sm:col-span-5'}>
                      <MovieCard movie={movie} onWatchTrailer={handleWatchTrailer} variant="compact" />
                    </div>
                    <div className={comingSoonMovies.length === 1 ? 'sm:col-span-8 md:col-span-9 space-y-4' : 'sm:col-span-7 space-y-3'}>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                        <span className="px-2.5 py-0.5 rounded bg-[#D71932]/15 text-[#D71932] font-medium">
                          Sắp khởi chiếu
                        </span>
                        {movie.releaseDate && (
                          <span className="inline-flex items-center gap-1.5 font-mono-code text-xs">
                            <Calendar className="w-3.5 h-3.5 text-[#71717A]" />
                            {formatDate(movie.releaseDate)}
                          </span>
                        )}
                        {movie.durationMinutes && (
                          <span className="inline-flex items-center gap-1 font-mono-code text-xs">
                            <Clock className="w-3.5 h-3.5 text-[#71717A]" />
                            {movie.durationMinutes} phút
                          </span>
                        )}
                      </div>

                      <h3 className="text-xl sm:text-2xl font-bold text-[#F5F3EF]">{movie.title}</h3>

                      <p className="text-sm text-[#A1A1AA] leading-relaxed line-clamp-3 max-w-2xl">
                        {movie.description ||
                          'Tác phẩm điện ảnh chuẩn bị đổ bộ tại các cụm rạp UTE Cinema. Xem trước trailer và theo dõi lịch mở bán vé sớm.'}
                      </p>

                      {(movie.director || movie.genres?.length > 0) && (
                        <div className="text-xs text-[#71717A] flex flex-wrap gap-x-5 gap-y-1">
                          {movie.director && (
                            <span>
                              Đạo diễn: <strong className="text-[#F5F3EF] font-medium">{movie.director}</strong>
                            </span>
                          )}
                          {movie.genres?.length > 0 && (
                            <span>
                              Thể loại: <strong className="text-[#F5F3EF] font-medium">{movie.genres.join(', ')}</strong>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <Link
                          to={`/movies/${movie.id}`}
                          className="px-5 py-2.5 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold inline-flex items-center gap-2 transition"
                        >
                          <span>Thông tin chi tiết</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                        {movie.trailerUrl && (
                          <button
                            type="button"
                            onClick={() => handleWatchTrailer(movie.trailerUrl, movie.title)}
                            className="px-4 py-2.5 rounded-lg bg-[#17171C] hover:bg-[#1E1E25] border border-white/10 text-xs font-medium text-[#F5F3EF] inline-flex items-center gap-2 transition cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current text-[#D71932]" />
                            <span>Xem trailer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CinemaReveal>
          ) : (
            <StaggerGroup className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 sm:gap-6">
              {comingSoonMovies.map((movie) => (
                <StaggerItem key={movie.id}>
                  <MovieCard movie={movie} onWatchTrailer={handleWatchTrailer} />
                </StaggerItem>
              ))}
            </StaggerGroup>
          )}
        </section>

        {/* SECTION C: EDITORIAL CINEMA EXPERIENCE & PROMOTIONS */}
        <CinemaReveal>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Visual Editorial Card */}
            <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-white/8 min-h-[300px] flex flex-col justify-end p-6 sm:p-8 bg-[#101014]">
              <img
                src="/images/concession-combo-banner.jpg"
                alt="Trải nghiệm bắp nước và phòng chiếu tại UTE Cinema"
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/60 to-transparent" />
              <div className="relative z-10 max-w-lg space-y-2.5">
                <span className="text-[11px] font-mono-code uppercase tracking-[0.18em] text-[#A1A1AA]">
                  Ưu đãi &amp; Bắp nước
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] leading-snug">
                  Trải nghiệm trọn vẹn từ ghế 3D đến quầy bắp nước
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Đặt trước combo bắp rang bơ và đồ uống khi chọn ghế để nhận ưu đãi trực tuyến cùng vé điện tử QR nhanh gọn.
                </p>
                <div className="pt-2">
                  <Link
                    to="/promotions"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F3EF] hover:text-[#D71932] transition"
                  >
                    <span>Khám phá chương trình ưu đãi</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Right: Clean Privilege List */}
            <div className="lg:col-span-5 rounded-2xl bg-[#101014] border border-white/8 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <span className="text-[11px] font-mono-code uppercase tracking-[0.18em] text-[#A1A1AA]">
                  Đặc quyền thành viên
                </span>
                <div className="divide-y divide-white/8">
                  <Link
                    to="/promotions"
                    className="py-3.5 flex items-center justify-between gap-4 group first:pt-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#F5F3EF] group-hover:text-[#D71932] transition">
                        Thứ 4 Vui Vẻ — Đồng giá 50.000đ
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        Áp dụng cho suất chiếu 2D vào thứ Tư hàng tuần
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-[#F5F3EF] shrink-0" />
                  </Link>
                  <Link
                    to="/promotions"
                    className="py-3.5 flex items-center justify-between gap-4 group"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#F5F3EF] group-hover:text-[#D71932] transition">
                        UTE Student U22 — Vé từ 45.000đ
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        Ưu đãi dành riêng cho học sinh, sinh viên
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-[#F5F3EF] shrink-0" />
                  </Link>
                  <Link
                    to="/cinemas"
                    className="py-3.5 flex items-center justify-between gap-4 group last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#F5F3EF] group-hover:text-[#D71932] transition">
                        Hệ thống phòng chiếu Laser &amp; Dolby Atmos
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        Xem vị trí các cụm rạp và bảng giá vé chuẩn
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#71717A] group-hover:text-[#F5F3EF] shrink-0" />
                  </Link>
                </div>
              </div>

              <Link
                to="/showtimes"
                className="w-full py-3 rounded-xl bg-[#17171C] hover:bg-[#1E1E25] border border-white/10 text-center text-xs font-semibold text-[#F5F3EF] transition"
              >
                Xem lịch chiếu hôm nay
              </Link>
            </div>
          </section>
        </CinemaReveal>
      </div>
    </div>
  );
}
