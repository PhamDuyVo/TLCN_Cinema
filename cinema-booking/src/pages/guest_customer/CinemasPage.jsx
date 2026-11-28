import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import axiosClient from '../../api/axiosClient';
import { dataOf, safeUrl } from '../../utils/booking';
import { CINEMA_EASE } from '../../components/common/CinemaMotion';
import { CinemaErrorState, CinemaEmptyState } from '../../components/common/CinemaStates';
import { hasValidCoords, haversineKm } from '../../components/cinema/CinemaLeafletMap';
import {
  MapPin,
  Phone,
  Clock,
  Search,
  LocateFixed,
  Navigation,
  ArrowUpRight,
  Images,
  Building2,
  X,
  ChevronLeft,
  ChevronRight,
  Armchair,
} from 'lucide-react';

const CinemaLeafletMap = lazy(() => import('../../components/cinema/CinemaLeafletMap'));

export function CinemasPage() {
  const location = useLocation();
  const [cinemas, setCinemas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [selectedId, setSelectedId] = useState(location.state?.selectedCinemaId || null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [albumOpen, setAlbumOpen] = useState(false);

  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState('');

  const railRef = useRef(null);
  const railItemRefs = useRef({});
  const railMountedRef = useRef(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    axiosClient
      .get('/cinemas')
      .then(dataOf)
      .then((list) => {
        if (!active) return;
        const rows = Array.isArray(list) ? list : [];
        setCinemas(rows);
        if (rows.length > 0) {
          setSelectedId((prev) => {
            if (prev && rows.some((c) => String(c.id) === String(prev))) return prev;
            return rows[0].id;
          });
        }
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || 'Không thể tải danh sách cụm rạp.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  const cities = useMemo(() => {
    const unique = Array.from(new Set(cinemas.map((c) => c.city).filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b, 'vi'));
  }, [cinemas]);

  const filteredCinemas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cinemas.filter((c) => {
      const cityOk = selectedCity === 'ALL' || c.city === selectedCity;
      if (!cityOk) return false;
      if (!q) return true;
      return (
        c.name?.toLowerCase().includes(q) ||
        c.address?.toLowerCase().includes(q) ||
        c.city?.toLowerCase().includes(q)
      );
    });
  }, [cinemas, selectedCity, searchQuery]);

  // Keep selectedId synced inside filtered list
  useEffect(() => {
    if (filteredCinemas.length === 0) return;
    if (!filteredCinemas.some((c) => String(c.id) === String(selectedId))) {
      setSelectedId(filteredCinemas[0].id);
    }
  }, [filteredCinemas, selectedId]);

  const selectedCinema = useMemo(
    () =>
      filteredCinemas.find((c) => String(c.id) === String(selectedId)) ||
      filteredCinemas[0] ||
      null,
    [filteredCinemas, selectedId]
  );

  // Build ordered photo list for selected cinema (cover first, then gallery)
  const selectedPhotos = useMemo(() => {
    if (!selectedCinema) return [];
    const photos = [];
    const seen = new Set();
    if (selectedCinema.coverImage && safeUrl(selectedCinema.coverImage)) {
      photos.push({
        id: 'cover',
        imageUrl: safeUrl(selectedCinema.coverImage),
        caption: selectedCinema.name,
      });
      seen.add(selectedCinema.coverImage);
    }
    (selectedCinema.galleryImages || []).forEach((img) => {
      const url = safeUrl(img.imageUrl);
      if (url && !seen.has(img.imageUrl)) {
        seen.add(img.imageUrl);
        photos.push({ id: img.id, imageUrl: url, caption: img.caption || selectedCinema.name });
      }
    });
    return photos;
  }, [selectedCinema]);

  // Reset active thumbnail & preload images when switching cinema
  useEffect(() => {
    setActivePhotoIdx(0);
    selectedPhotos.slice(0, 4).forEach((p) => {
      const img = new Image();
      img.src = p.imageUrl;
    });
  }, [selectedCinema?.id]);

  // Auto-scroll Cinema Gallery Rail to active cinema (only after user interaction, not initial load)
  useEffect(() => {
    if (!selectedCinema) return;
    if (!railMountedRef.current) {
      railMountedRef.current = true;
      return;
    }
    const node = railItemRefs.current[selectedCinema.id];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [selectedCinema?.id]);

  const handleFindNearest = () => {
    setGeoNotice('');
    if (!navigator.geolocation) {
      setGeoNotice('Trình duyệt không hỗ trợ định vị vị trí.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setUserCoords(coords);
        setLocating(false);

        const withCoords = filteredCinemas.filter(hasValidCoords);
        if (withCoords.length === 0) {
          setGeoNotice('Chưa có cụm rạp nào được gắn tọa độ bản đồ để tính khoảng cách.');
          return;
        }
        let nearest = withCoords[0];
        let minDist = haversineKm(coords.latitude, coords.longitude, nearest.latitude, nearest.longitude);
        for (let i = 1; i < withCoords.length; i += 1) {
          const d = haversineKm(coords.latitude, coords.longitude, withCoords[i].latitude, withCoords[i].longitude);
          if (d < minDist) {
            minDist = d;
            nearest = withCoords[i];
          }
        }
        setSelectedId(nearest.id);
        setGeoNotice(`Rạp gần nhất: ${nearest.name} (~${minDist.toFixed(1)} km đường chim bay)`);
      },
      () => {
        setLocating(false);
        setGeoNotice('Không thể truy cập vị trí. Vui lòng cấp quyền định vị trong trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const distanceKm = useMemo(() => {
    if (!userCoords || !hasValidCoords(selectedCinema)) return null;
    return haversineKm(
      userCoords.latitude,
      userCoords.longitude,
      selectedCinema.latitude,
      selectedCinema.longitude
    );
  }, [userCoords, selectedCinema]);

  const directionsHref = useMemo(() => {
    if (!selectedCinema) return null;
    if (hasValidCoords(selectedCinema)) {
      return `https://www.google.com/maps/dir/?api=1&destination=${selectedCinema.latitude},${selectedCinema.longitude}`;
    }
    if (selectedCinema.address) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${selectedCinema.name} ${selectedCinema.address}`
      )}`;
    }
    return null;
  }, [selectedCinema]);

  const activePhoto = selectedPhotos[activePhotoIdx] || selectedPhotos[0] || null;
  const mappedCount = filteredCinemas.filter(hasValidCoords).length;

  return (
    <div className="min-h-screen bg-[#09090B] pt-24 pb-20">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
        {/* Editorial Header & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-4 border-b border-white/10">
          <div>
            <p className="text-[11px] font-mono-code uppercase tracking-[0.24em] text-[#D71932]">
              Hệ thống rạp UTE Cinema
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#F5F3EF] tracking-tight mt-1.5">
              Khám phá không gian điện ảnh
            </h1>
            <p className="text-sm text-[#A1A1AA] mt-2 max-w-2xl">
              Chọn cụm rạp trực tiếp trên bản đồ hoặc thanh khám phá bên dưới để xem không gian kiến trúc, phòng chiếu và chỉ đường.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm cụm rạp, địa chỉ..."
                className="w-full bg-[#121216] border border-white/12 focus:border-[#D71932] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F5F3EF] placeholder-[#71717A] outline-none"
              />
            </div>

            <select
              aria-label="Lọc theo khu vực"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="bg-[#121216] border border-white/12 focus:border-[#D71932] rounded-xl px-3 py-2 text-xs text-[#F5F3EF] outline-none cursor-pointer"
            >
              <option value="ALL">Tất cả khu vực</option>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleFindNearest}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181E] hover:bg-[#22222A] border border-white/12 text-xs font-medium text-[#F5F3EF] transition cursor-pointer disabled:opacity-60"
            >
              <LocateFixed className={`w-3.5 h-3.5 text-[#D71932] ${locating ? 'animate-spin' : ''}`} />
              <span>{locating ? 'Đang định vị...' : 'Tìm rạp gần tôi'}</span>
            </button>
          </div>
        </div>

        {geoNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-[#121216] border border-white/10 text-xs text-[#E4E4E7] flex items-center justify-between gap-3">
            <span>{geoNotice}</span>
            <button
              type="button"
              onClick={() => setGeoNotice('')}
              className="text-[#71717A] hover:text-white cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-[420px] lg:h-[560px] rounded-2xl bg-[#141418] border border-white/8" />
            <div className="lg:col-span-5 h-[420px] lg:h-[560px] rounded-2xl bg-[#141418] border border-white/8" />
          </div>
        ) : error ? (
          <CinemaErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
        ) : filteredCinemas.length === 0 ? (
          <CinemaEmptyState
            title="Không tìm thấy cụm rạp phù hợp"
            description="Thử thay đổi từ khóa tìm kiếm hoặc chọn lại khu vực khác."
            onReset={() => {
              setSearchQuery('');
              setSelectedCity('ALL');
            }}
          />
        ) : (
          <>
            {/* MAIN SPLIT: ~55% Interactive Map (Left) + ~45% Cinema Gallery & Info (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* LEFT: INTERACTIVE MAP (7/12 ≈ 58%) */}
              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-white/10 bg-[#101014] min-h-[340px] h-[380px] lg:h-[580px]">
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#A1A1AA] bg-[#101014]">
                      Đang khởi tạo bản đồ cụm rạp…
                    </div>
                  }
                >
                  <CinemaLeafletMap
                    cinemas={filteredCinemas}
                    selectedId={selectedCinema?.id}
                    onSelectCinema={(c) => setSelectedId(c.id)}
                    userCoords={userCoords}
                    className="w-full h-full"
                  />
                </Suspense>

                {mappedCount === 0 && (
                  <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[400] px-4 py-2.5 rounded-xl bg-[#09090B]/90 border border-white/12 text-xs text-[#A1A1AA] backdrop-blur-md">
                    Các cụm rạp hiện chưa được Admin cập nhật tọa độ GPS. Bạn vẫn có thể khám phá thông tin và hình ảnh ở bảng bên cạnh.
                  </div>
                )}
              </div>

              {/* RIGHT: SELECTED CINEMA GALLERY & INFO (5/12 ≈ 42%) */}
              <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#111115] overflow-hidden flex flex-col">
                {selectedCinema && (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={selectedCinema.id}
                      initial={{
                        opacity: 0.35,
                        x: 24,
                        clipPath: 'polygon(8% 0%, 100% 0%, 100% 100%, 0% 100%)',
                      }}
                      animate={{
                        opacity: 1,
                        x: 0,
                        clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
                      }}
                      exit={{ opacity: 0.25, x: -18 }}
                      transition={{ duration: 0.58, ease: CINEMA_EASE }}
                      className="flex flex-col h-full"
                    >
                      {/* Cover / Active Image */}
                      <div className="relative aspect-[16/10] w-full bg-[#16161C] overflow-hidden border-b border-white/8">
                        {activePhoto ? (
                          <img
                            src={activePhoto.imageUrl}
                            alt={activePhoto.caption || selectedCinema.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#71717A] bg-[#141418]">
                            <Building2 className="w-9 h-9 opacity-45" />
                            <span className="text-xs">Chưa có hình ảnh không gian rạp</span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#111115] via-transparent to-black/20 pointer-events-none" />

                        {selectedPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setAlbumOpen(true)}
                            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 border border-white/15 text-[11px] font-medium text-[#F5F3EF] inline-flex items-center gap-1.5 backdrop-blur-md transition cursor-pointer"
                          >
                            <Images className="w-3.5 h-3.5 text-[#D71932]" />
                            <span>Xem album ({selectedPhotos.length})</span>
                          </button>
                        )}
                      </div>

                      {/* Thumbnails Strip */}
                      {selectedPhotos.length > 1 && (
                        <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto ute-no-scrollbar">
                          {selectedPhotos.slice(0, 6).map((photo, idx) => (
                            <button
                              key={photo.id || idx}
                              type="button"
                              onClick={() => setActivePhotoIdx(idx)}
                              className={`relative w-16 h-10 rounded-lg overflow-hidden shrink-0 border transition cursor-pointer ${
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

                      {/* Info Body */}
                      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="text-[11px] font-mono-code uppercase tracking-wider text-[#D71932]">
                                {selectedCinema.city}
                              </span>
                              <h2 className="text-xl sm:text-2xl font-bold text-[#F5F3EF] tracking-tight mt-0.5">
                                {selectedCinema.name}
                              </h2>
                            </div>
                            {distanceKm !== null && (
                              <span className="shrink-0 text-[11px] font-mono-code text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/25 px-2.5 py-1 rounded-md">
                                ~{distanceKm.toFixed(1)} km (đường chim bay)
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5 text-xs text-[#A1A1AA]">
                            <p className="flex items-start gap-2">
                              <MapPin className="w-3.5 h-3.5 text-[#D71932] shrink-0 mt-0.5" />
                              <span>{selectedCinema.address}</span>
                            </p>
                            {selectedCinema.hotline && (
                              <p className="flex items-center gap-2">
                                <Phone className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                                <span>{selectedCinema.hotline}</span>
                              </p>
                            )}
                            {selectedCinema.openingHours && (
                              <p className="flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                                <span>{selectedCinema.openingHours}</span>
                              </p>
                            )}
                            {typeof selectedCinema.hallCount === 'number' && selectedCinema.hallCount > 0 && (
                              <p className="flex items-center gap-2">
                                <Armchair className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                                <span>{selectedCinema.hallCount} phòng chiếu đang hoạt động</span>
                              </p>
                            )}
                          </div>

                          {selectedCinema.description && (
                            <p className="text-xs text-[#D4D4D8] leading-relaxed line-clamp-3 pt-1">
                              {selectedCinema.description}
                            </p>
                          )}

                          {selectedCinema.amenities?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {selectedCinema.amenities.map((item) => (
                                <span
                                  key={item}
                                  className="px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/10 text-[11px] text-[#E4E4E7]"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Action Footer */}
                        <div className="pt-3 border-t border-white/8 flex flex-wrap items-center gap-2.5">
                          <Link
                            to={`/cinemas/${selectedCinema.id}`}
                            state={{ cinema: selectedCinema }}
                            className="flex-1 min-w-[130px] px-4 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <span>Khám phá rạp</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to={`/showtimes?cinemaId=${selectedCinema.id}`}
                            className="px-3.5 py-2.5 rounded-xl bg-[#18181E] hover:bg-[#23232C] border border-white/12 text-xs font-medium text-[#F5F3EF] transition"
                          >
                            Xem lịch chiếu
                          </Link>
                          {directionsHref && (
                            <a
                              href={directionsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2.5 rounded-xl bg-[#18181E] hover:bg-[#23232C] border border-white/12 text-xs font-medium text-[#F5F3EF] inline-flex items-center gap-1.5 transition"
                            >
                              <Navigation className="w-3.5 h-3.5 text-[#D71932]" />
                              <span>Chỉ đường</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </div>

            {/* CINEMA GALLERY RAIL (Bottom Horizontal Discovery Bar) */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono-code uppercase tracking-[0.2em] text-[#A1A1AA]">
                  Danh sách cụm rạp ({filteredCinemas.length})
                </span>
              </div>
              <LayoutGroup id="cinema-gallery-rail">
                <div
                  ref={railRef}
                  className="flex items-stretch gap-3.5 overflow-x-auto pb-2 ute-no-scrollbar"
                >
                  {filteredCinemas.map((cinema) => {
                    const active = String(cinema.id) === String(selectedCinema?.id);
                    const thumb =
                      safeUrl(cinema.coverImage) || safeUrl(cinema.galleryImages?.[0]?.imageUrl);
                    return (
                      <button
                        key={cinema.id}
                        ref={(el) => {
                          if (el) railItemRefs.current[cinema.id] = el;
                        }}
                        type="button"
                        onClick={() => setSelectedId(cinema.id)}
                        className={`relative group w-64 shrink-0 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#17171D] border-white/20'
                            : 'bg-[#101014] border-white/8 hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#18181F] shrink-0 border border-white/8 flex items-center justify-center">
                            {thumb ? (
                              <img src={thumb} alt={cinema.name} className="w-full h-full object-cover" />
                            ) : (
                              <Building2 className="w-5 h-5 text-[#52525B]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F5F3EF] truncate">{cinema.name}</p>
                            <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">{cinema.city}</p>
                          </div>
                        </div>
                        {active && (
                          <motion.span
                            layoutId="cinema-rail-indicator"
                            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                            className="absolute inset-x-3 bottom-0 h-[2px] bg-[#D71932] rounded-full"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </div>
          </>
        )}
      </div>

      {/* ALBUM LIGHTBOX MODAL */}
      <AnimatePresence>
        {albumOpen && selectedPhotos.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[85] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8"
            onClick={() => setAlbumOpen(false)}
          >
            <div
              className="relative max-w-5xl w-full flex flex-col gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between text-[#F5F3EF]">
                <div>
                  <h3 className="text-base font-semibold">{selectedCinema?.name}</h3>
                  <p className="text-xs text-[#A1A1AA]">
                    Ảnh {activePhotoIdx + 1} / {selectedPhotos.length}
                    {activePhoto?.caption ? ` — ${activePhoto.caption}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlbumOpen(false)}
                  aria-label="Đóng album"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#D71932] flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative aspect-[16/9] w-full bg-[#09090B] rounded-xl overflow-hidden border border-white/10 flex items-center justify-center">
                <img
                  src={activePhoto?.imageUrl}
                  alt={activePhoto?.caption || selectedCinema?.name}
                  className="w-full h-full object-contain"
                />
                {selectedPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActivePhotoIdx((i) => (i - 1 + selectedPhotos.length) % selectedPhotos.length)
                      }
                      aria-label="Ảnh trước"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 hover:bg-[#D71932] text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIdx((i) => (i + 1) % selectedPhotos.length)}
                      aria-label="Ảnh tiếp theo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 hover:bg-[#D71932] text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default CinemasPage;
