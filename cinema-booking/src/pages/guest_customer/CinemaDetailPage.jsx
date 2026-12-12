import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import axiosClient from '../../api/axiosClient';
import { dataOf, safeUrl, vietnamDate, serverTime } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(serverTime(iso));
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}
import { CINEMA_EASE, CinemaReveal } from '../../components/common/CinemaMotion';
import { CinemaErrorState, CinemaEmptyState } from '../../components/common/CinemaStates';
import { hasValidCoords } from '../../components/cinema/CinemaLeafletMap';
import {
  ArrowLeft,
  MapPin,
  Phone,
  Clock,
  Navigation,
  Armchair,
  Building2,
  Ticket,
  Calendar,
  Star,
  ExternalLink,
} from 'lucide-react';

const CinemaLeafletMap = lazy(() => import('../../components/cinema/CinemaLeafletMap'));

export function CinemaDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [cinema, setCinema] = useState(location.state?.cinema || null);
  const [halls, setHalls] = useState([]);
  const [googleReviews, setGoogleReviews] = useState(null);
  const [showtimesData, setShowtimesData] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => vietnamDate());
  const [loading, setLoading] = useState(!location.state?.cinema);
  const [showtimesLoading, setShowtimesLoading] = useState(true);
  const [error, setError] = useState('');
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const dates5 = useMemo(() => {
    const list = [];
    const todayStr = vietnamDate();
    const base = new Date(`${todayStr}T12:00:00+07:00`);
    const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    for (let i = 0; i < 5; i += 1) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      list.push({
        iso,
        label: i === 0 ? 'Hôm nay' : weekdays[d.getDay()],
        short: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      });
    }
    return list;
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([
      axiosClient.get(`/cinemas/${id}`).then(dataOf),
      axiosClient.get(`/cinemas/${id}/halls`).then(dataOf).catch(() => []),
      axiosClient.get(`/cinemas/${id}/google-reviews`).then(dataOf).catch(() => null),
    ])
      .then(([cinemaRes, hallsRes, gReviewsRes]) => {
        if (!active) return;
        setCinema(cinemaRes);
        setHalls(Array.isArray(hallsRes) ? hallsRes : []);
        setGoogleReviews(gReviewsRes && (gReviewsRes.rating || gReviewsRes.reviews?.length) ? gReviewsRes : null);
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || 'Không thể tải thông tin cụm rạp.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    setShowtimesLoading(true);
    axiosClient
      .get(`/cinemas/${id}/showtimes`, { params: { date: selectedDate } })
      .then(dataOf)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : [];
        const cinemaEntry = list[0];
        setShowtimesData(cinemaEntry?.movies || []);
      })
      .catch(() => {
        if (active) setShowtimesData([]);
      })
      .finally(() => {
        if (active) setShowtimesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, selectedDate]);

  const photos = useMemo(() => {
    if (!cinema) return [];
    const list = [];
    const seen = new Set();
    if (cinema.coverImage && safeUrl(cinema.coverImage)) {
      list.push({ id: 'cover', imageUrl: safeUrl(cinema.coverImage), caption: cinema.name });
      seen.add(cinema.coverImage);
    }
    (cinema.galleryImages || []).forEach((img) => {
      const url = safeUrl(img.imageUrl);
      if (url && !seen.has(img.imageUrl)) {
        seen.add(img.imageUrl);
        list.push({ id: img.id, imageUrl: url, caption: img.caption || cinema.name });
      }
    });
    return list;
  }, [cinema]);

  const activePhoto = photos[activePhotoIdx] || photos[0] || null;
  const directionsHref = cinema
    ? hasValidCoords(cinema)
      ? `https://www.google.com/maps/dir/?api=1&destination=${cinema.latitude},${cinema.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cinema.name} ${cinema.address}`)}`
    : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] pt-24 pb-16 max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="h-[340px] rounded-2xl bg-[#141418] border border-white/8" />
        <div className="h-48 rounded-2xl bg-[#141418] border border-white/8" />
      </div>
    );
  }

  if (error || !cinema) {
    return (
      <div className="min-h-screen bg-[#09090B] pt-28 pb-16 max-w-3xl mx-auto px-4">
        <CinemaErrorState message={error || 'Không tìm thấy cụm rạp.'} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] pt-24 pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Back link */}
        <div>
          <Link
            to="/cinemas"
            state={{ selectedCinemaId: cinema.id }}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại bản đồ cụm rạp</span>
          </Link>
        </div>

        {/* Hero Showcase */}
        <motion.section
          initial={{ opacity: 0.75, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: CINEMA_EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          <div className="lg:col-span-7 space-y-3">
            <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#141418] border border-white/10">
              {activePhoto ? (
                <img
                  src={activePhoto.imageUrl}
                  alt={activePhoto.caption || cinema.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#71717A]">
                  <Building2 className="w-10 h-10 opacity-45" />
                  <span className="text-xs">Chưa có hình ảnh chi nhánh</span>
                </div>
              )}
            </div>

            {photos.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1 ute-no-scrollbar">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.id || idx}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`w-20 h-14 rounded-xl overflow-hidden shrink-0 border transition cursor-pointer ${
                      idx === activePhotoIdx
                        ? 'border-[#D71932] ring-1 ring-[#D71932]'
                        : 'border-white/10 opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img src={photo.imageUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div>
              <span className="text-[11px] font-mono-code uppercase tracking-[0.22em] text-[#D71932]">
                {cinema.city}
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#F5F3EF] tracking-tight mt-1">
                {cinema.name}
              </h1>
            </div>

            <div className="space-y-2.5 text-sm text-[#A1A1AA]">
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#D71932] shrink-0 mt-0.5" />
                <span>{cinema.address}</span>
              </p>
              {cinema.hotline && (
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#71717A] shrink-0" />
                  <span>{cinema.hotline}</span>
                </p>
              )}
              {cinema.openingHours && (
                <p className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#71717A] shrink-0" />
                  <span>{cinema.openingHours}</span>
                </p>
              )}
            </div>

            {cinema.description && (
              <p className="text-sm text-[#D4D4D8] leading-relaxed">{cinema.description}</p>
            )}

            {cinema.amenities?.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-mono-code uppercase tracking-wider text-[#71717A]">
                  Tiện ích tại rạp
                </p>
                <div className="flex flex-wrap gap-2">
                  {cinema.amenities.map((a) => (
                    <span
                      key={a}
                      className="px-3 py-1 rounded-lg bg-[#141418] border border-white/10 text-xs text-[#E4E4E7]"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {directionsHref && (
              <a
                href={directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold transition"
              >
                <Navigation className="w-4 h-4" />
                <span>Chỉ đường đến rạp</span>
              </a>
            )}
          </div>
        </motion.section>

        {/* Halls & Map */}
        <CinemaReveal className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-xl font-bold text-[#F5F3EF]">Phòng chiếu ({halls.length})</h2>
            {halls.length > 0 ? (
              <div className="space-y-2.5">
                {halls.map((hall) => (
                  <div
                    key={hall.id}
                    className="p-4 rounded-xl bg-[#111115] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#D71932]/15 text-[#D71932] flex items-center justify-center">
                        <Armchair className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#F5F3EF]">{hall.name}</p>
                        <p className="text-xs text-[#A1A1AA]">
                          {hall.screenType || '2D'} · {hall.totalSeats} ghế
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#71717A]">Chưa có thông tin phòng chiếu.</p>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-xl font-bold text-[#F5F3EF]">Vị trí trên bản đồ</h2>
            <div className="h-[280px] rounded-2xl overflow-hidden border border-white/10 bg-[#101014]">
              {hasValidCoords(cinema) ? (
                <Suspense fallback={<div className="w-full h-full bg-[#101014]" />}>
                  <CinemaLeafletMap cinemas={[cinema]} selectedId={cinema.id} className="w-full h-full" />
                </Suspense>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[#71717A]">
                  Cụm rạp này chưa được gắn tọa độ GPS.
                </div>
              )}
            </div>
          </div>
        </CinemaReveal>

        {/* Google Maps Rating & Reviews (only rendered when Google Maps data exists for this address) */}
        {googleReviews && (googleReviews.rating || googleReviews.reviews?.length > 0) && (
          <CinemaReveal className="space-y-5 pt-4 border-t border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span className="text-base font-black">{Number(googleReviews.rating || 0).toFixed(1)}</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#F5F3EF]">Đánh giá trên Google Maps</h2>
                  {googleReviews.userRatingsTotal > 0 && (
                    <p className="text-xs text-[#A1A1AA]">
                      {googleReviews.userRatingsTotal.toLocaleString('vi-VN')} lượt đánh giá tại địa chỉ cụm rạp
                    </p>
                  )}
                </div>
              </div>
              {googleReviews.googleMapsUrl && (
                <a
                  href={googleReviews.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF] border border-white/10 px-3 py-2 rounded-xl bg-[#121216] transition self-start sm:self-auto"
                >
                  Xem trên Google Maps <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {googleReviews.reviews?.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {googleReviews.reviews.slice(0, 6).map((rev, idx) => (
                  <article
                    key={`${rev.authorName}-${idx}`}
                    className="rounded-2xl bg-[#121216] border border-white/10 p-4 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {rev.profilePhotoUrl ? (
                            <img
                              src={rev.profilePhotoUrl}
                              alt={rev.authorName}
                              className="w-7 h-7 rounded-full object-cover border border-white/10 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-white/10 text-xs font-bold flex items-center justify-center text-[#F5F3EF] shrink-0">
                              {(rev.authorName || 'G').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F5F3EF] truncate">{rev.authorName || 'Người dùng Google'}</p>
                            {rev.relativeTimeDescription && (
                              <p className="text-[10px] text-[#71717A]">{rev.relativeTimeDescription}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3 h-3 ${
                                star <= (rev.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-zinc-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      {rev.text && (
                        <p className="text-xs text-[#D4D4D8] leading-relaxed line-clamp-4">{rev.text}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </CinemaReveal>
        )}

        {/* Showtimes at this Cinema */}
        <CinemaReveal className="space-y-5 pt-4 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-5 h-5 text-[#D71932]" />
              <h2 className="text-2xl font-bold text-[#F5F3EF]">Lịch chiếu tại {cinema.name}</h2>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {dates5.map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDate(d.iso)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition shrink-0 cursor-pointer ${
                    selectedDate === d.iso
                      ? 'bg-[#D71932] border-[#D71932] text-white'
                      : 'bg-[#121216] border-white/10 text-[#A1A1AA] hover:text-[#F5F3EF]'
                  }`}
                >
                  {d.label} ({d.short})
                </button>
              ))}
            </div>
          </div>

          {showtimesLoading ? (
            <div className="h-36 rounded-2xl bg-[#141418] border border-white/8" />
          ) : showtimesData.length === 0 ? (
            <CinemaEmptyState
              title="Chưa có suất chiếu trong ngày này"
              description="Vui lòng chọn ngày khác hoặc xem toàn bộ lịch chiếu."
              ctaTo="/showtimes"
              ctaLabel="Xem tất cả lịch chiếu"
            />
          ) : (
            <div className="space-y-4">
              {showtimesData.map((movieItem) => (
                <div
                  key={movieItem.movieId}
                  className="p-4 sm:p-5 rounded-2xl bg-[#111115] border border-white/10 flex flex-col sm:flex-row gap-4"
                >
                  {movieItem.posterUrl && (
                    <Link to={`/movies/${movieItem.movieId}`} className="w-20 aspect-[2/3] rounded-lg overflow-hidden shrink-0 bg-[#18181D]">
                      <img
                        src={safeUrl(movieItem.posterUrl)}
                        alt={movieItem.title}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                  )}
                  <div className="flex-1 space-y-3">
                    <div>
                      <Link
                        to={`/movies/${movieItem.movieId}`}
                        className="text-base font-bold text-[#F5F3EF] hover:text-[#D71932] transition"
                      >
                        {movieItem.title}
                      </Link>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">
                        {movieItem.durationMinutes} phút · {movieItem.ageRating || 'P'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(movieItem.showtimes || []).map((slot) => (
                        <Link
                          key={slot.showtimeId}
                          to={`/booking/${slot.showtimeId}`}
                          className="px-3.5 py-2 rounded-xl bg-[#18181E] hover:bg-[#D71932] border border-white/10 hover:border-[#D71932] text-xs font-medium text-[#F5F3EF] inline-flex items-center gap-2 transition"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>{formatTime(slot.startTime)}</span>
                          <span className="text-[10px] opacity-75">
                            {slot.screenType} · {formatCurrency(slot.basePrice)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CinemaReveal>
      </div>
    </div>
  );
}

export default CinemaDetailPage;
