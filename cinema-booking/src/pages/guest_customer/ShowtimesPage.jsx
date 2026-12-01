import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import axiosClient from '../../api/axiosClient';
import movieApi from '../../api/movieApi';
import showtimeApi from '../../api/showtimeApi';
import {
  CinemaErrorState,
  CinemaEmptyState,
} from '../../components/common/CinemaStates';
import { CINEMA_EASE } from '../../components/common/CinemaMotion';
import { dataOf, errorMessage, serverTime, safeUrl, vietnamDate } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';
import { Film, MapPin, ArrowUpRight } from 'lucide-react';

export default function ShowtimesPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'cinema' ? 'cinema' : 'movie';
  const initialCinemaId = searchParams.get('cinemaId') || '';
  const [viewMode, setViewMode] = useState(initialMode);

  const [movies, setMovies] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedDate, setSelectedDate] = useState(vietnamDate());
  const [selectedCinemaId, setSelectedCinemaId] = useState('');
  const [groupedShowtimes, setGroupedShowtimes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const dates7 = (() => {
    const list = [];
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      list.push(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(d)
      );
    }
    return list;
  })();

  useEffect(() => {
    let active = true;
    Promise.all([
      movieApi.getAllMovies('now_showing').then(dataOf),
      axiosClient.get('/cinemas').then(dataOf),
    ])
      .then(([movieList, cinemaList]) => {
        if (!active) return;
        setMovies(movieList || []);
        setCinemas(cinemaList || []);
        if (initialCinemaId && cinemaList?.some((c) => String(c.id) === initialCinemaId)) {
          setSelectedCinemaId(initialCinemaId);
        } else if (cinemaList && cinemaList.length > 0) {
          setSelectedCinemaId(String(cinemaList[0].id));
        }
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [retry, initialCinemaId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    showtimeApi
      .getGroupedShowtimes({ date: selectedDate })
      .then(dataOf)
      .then((data) => {
        if (!active) return;
        setGroupedShowtimes(data || []);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, retry]);

  const cities = [...new Set(cinemas.map((c) => c.city).filter(Boolean))].sort();
  const filteredCinemas = cinemas.filter((c) => !selectedCity || c.city === selectedCity);

  return (
    <div className="min-h-screen text-[#F5F3EF] pb-24">
      {/* Page Header */}
      <div className="border-b border-white/8 bg-[#101014] py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mb-2">
              Hệ thống rạp UTE Cinema
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#F5F3EF] tracking-tight">
              Lịch chiếu phim
            </h1>
            <p className="text-sm text-[#A1A1AA] mt-1.5">
              Tra cứu suất chiếu theo từng bộ phim hoặc theo cụm rạp gần bạn
            </p>
          </div>

          {/* Mode Toggle with Sliding Indicator */}
          <div className="flex bg-[#17171C] p-1 rounded-xl border border-white/8 w-fit">
            {[
              { id: 'movie', label: 'Theo phim', icon: Film },
              { id: 'cinema', label: 'Theo cụm rạp', icon: MapPin },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`relative px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="showtime-mode-pill"
                      transition={{ duration: 0.25, ease: CINEMA_EASE }}
                      className="absolute inset-0 bg-[#D71932] rounded-lg"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 space-y-8">
        {/* Date & Area Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/8">
          <div className="flex gap-2.5 overflow-x-auto pb-1 ute-no-scrollbar">
            {dates7.map((day) => {
              const isToday = day === vietnamDate();
              const dObj = new Date(day + 'T12:00:00+07:00');
              const weekday = isToday
                ? 'Hôm nay'
                : new Intl.DateTimeFormat('vi-VN', { weekday: 'short' }).format(dObj);
              const isSelected = selectedDate === day;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className={`relative shrink-0 min-w-[92px] py-2.5 px-3.5 rounded-xl border text-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#D71932] text-white'
                      : 'bg-[#101014] border-white/8 text-[#A1A1AA] hover:border-white/20 hover:text-[#F5F3EF]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="showtime-date-pill"
                      transition={{ duration: 0.25, ease: CINEMA_EASE }}
                      className="absolute inset-0 bg-[#D71932] rounded-[11px]"
                    />
                  )}
                  <span className="relative z-10 block text-[11px] opacity-85">{weekday}</span>
                  <span className="relative z-10 block text-base font-bold font-mono-code mt-0.5">
                    {day.slice(8)}/{day.slice(5, 7)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="st-city" className="text-xs text-[#71717A]">
              Khu vực:
            </label>
            <select
              id="st-city"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="bg-[#17171C] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-[#F5F3EF] font-medium focus:outline-none focus:border-[#D71932] cursor-pointer"
            >
              <option value="" className="bg-[#17171C]">Tất cả khu vực</option>
              {cities.map((city) => (
                <option key={city} value={city} className="bg-[#17171C]">
                  {city}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 rounded-2xl bg-[#101014] border border-white/8" />
            ))}
          </div>
        ) : error ? (
          <CinemaErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
        ) : viewMode === 'movie' ? (
          <div className="space-y-6">
            {movies.map((movie) => {
              const movieVenues = groupedShowtimes
                .filter((cg) => !selectedCity || cg.city === selectedCity || !cg.city)
                .map((cinemaGroup) => {
                  const foundMovie = (cinemaGroup.movies || []).find((m) => m.movieId === movie.id);
                  return foundMovie
                    ? {
                        cinemaId: cinemaGroup.cinemaId,
                        cinemaName: cinemaGroup.cinemaName,
                        slots: foundMovie.showtimes || foundMovie.slots || [],
                      }
                    : null;
                })
                .filter(Boolean);

              return (
                <article
                  key={movie.id}
                  className="bg-[#101014] border border-white/8 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row gap-6"
                >
                  <div className="flex gap-4 w-full md:w-72 shrink-0">
                    <Link
                      to={`/movies/${movie.id}`}
                      className="w-24 h-36 bg-[#17171C] rounded-xl overflow-hidden shrink-0 border border-white/10"
                    >
                      <img
                        src={safeUrl(movie.posterUrl) || '/images/cinema-hall-editorial.jpg'}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                    <div className="min-w-0">
                      {movie.ageRating && (
                        <span className="inline-block bg-white/10 text-[#F5F3EF] font-mono-code text-[10px] px-2 py-0.5 rounded mb-1.5">
                          {movie.ageRating}
                        </span>
                      )}
                      <h2 className="font-semibold text-base text-[#F5F3EF] leading-snug">
                        {movie.title}
                      </h2>
                      <p className="text-xs text-[#71717A] mt-1.5">
                        {movie.durationMinutes} phút
                      </p>
                      <Link
                        to={`/movies/${movie.id}`}
                        className="text-xs text-[#D71932] hover:underline font-medium mt-3 inline-flex items-center gap-1"
                      >
                        Chi tiết <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  <div className="flex-1 border-t md:border-t-0 md:border-l border-white/8 pt-4 md:pt-0 md:pl-6">
                    {movieVenues.length === 0 ? (
                      <p className="text-xs text-[#71717A] py-4">
                        Chưa có suất chiếu vào ngày đã chọn. Vui lòng thử ngày khác.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {movieVenues.map((venue) => (
                          <div key={venue.cinemaId} className="space-y-2.5">
                            <h3 className="font-medium text-xs text-[#A1A1AA] flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#D71932]" />
                              {venue.cinemaName}
                            </h3>
                            <div className="flex flex-wrap gap-2.5">
                              {venue.slots.map((slot) => {
                                const timeStr = new Intl.DateTimeFormat('vi-VN', {
                                  timeZone: 'Asia/Ho_Chi_Minh',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }).format(new Date(serverTime(slot.startTime)));

                                return (
                                  <Link
                                    key={slot.showtimeId}
                                    to={`/booking/${slot.showtimeId}`}
                                    className="group bg-[#17171C] hover:bg-[#D71932] border border-white/10 hover:border-[#D71932] rounded-xl px-3.5 py-2 min-w-[88px] text-center transition"
                                  >
                                    <span className="block font-mono-code font-semibold text-sm text-[#F5F3EF] group-hover:text-white">
                                      {timeStr}
                                    </span>
                                    <span className="block text-[10px] text-[#71717A] group-hover:text-white/85 mt-0.5">
                                      {slot.hallName || '2D'} · {formatCurrency(slot.basePrice)}
                                    </span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex gap-2.5 overflow-x-auto pb-2 ute-no-scrollbar">
              {filteredCinemas.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCinemaId(String(c.id))}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-semibold shrink-0 transition cursor-pointer ${
                    selectedCinemaId === String(c.id)
                      ? 'bg-[#D71932] border-[#D71932] text-white'
                      : 'bg-[#101014] border-white/8 text-[#A1A1AA] hover:border-white/20 hover:text-[#F5F3EF]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {(() => {
              const currentVenue = groupedShowtimes.find(
                (g) => String(g.cinemaId) === selectedCinemaId
              );
              if (!currentVenue || !currentVenue.movies || currentVenue.movies.length === 0) {
                return (
                  <CinemaEmptyState
                    title="Chưa có suất chiếu tại rạp trong ngày đã chọn"
                    description="Vui lòng chọn ngày khác hoặc chuyển sang cụm rạp khác."
                  />
                );
              }

              return (
                <div className="space-y-5">
                  {currentVenue.movies.map((m) => (
                    <div
                      key={m.movieId}
                      className="bg-[#101014] border border-white/8 rounded-2xl p-6 space-y-4"
                    >
                      <h3 className="text-lg font-semibold text-[#F5F3EF]">
                        {m.title || m.movieTitle}
                      </h3>
                      <div className="flex flex-wrap gap-2.5">
                        {(m.showtimes || m.slots || []).map((slot) => {
                          const timeStr = new Intl.DateTimeFormat('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(serverTime(slot.startTime)));

                          return (
                            <Link
                              key={slot.showtimeId}
                              to={`/booking/${slot.showtimeId}`}
                              className="group bg-[#17171C] hover:bg-[#D71932] border border-white/10 hover:border-[#D71932] rounded-xl px-4 py-2.5 min-w-[96px] text-center transition"
                            >
                              <span className="block font-mono-code font-semibold text-sm text-[#F5F3EF] group-hover:text-white">
                                {timeStr}
                              </span>
                              <span className="block text-[11px] text-[#71717A] group-hover:text-white/85 mt-0.5">
                                {slot.hallName || '2D'} · {formatCurrency(slot.basePrice)}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
