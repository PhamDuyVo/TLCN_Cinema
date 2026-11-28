import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Ticket, Film, Play, Gauge, RotateCcw, Loader2, ArrowLeft } from 'lucide-react';
import { DEFAULT_POSTER_THEME, extractPosterTheme } from '../../utils/posterTheme';
import { safeUrl } from '../../utils/booking';
import mediaLibraryApi from '../../api/mediaLibraryApi';

const CinemaPortalContext = createContext(null);

export function useCinemaPortal() {
  const ctx = useContext(CinemaPortalContext);
  if (!ctx) {
    throw new Error('useCinemaPortal must be used inside CinemaPortalProvider');
  }
  return ctx;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function getYoutubeEmbed(url) {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );
  return match ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&rel=0&modestbranding=1` : null;
}

function isDirectStreamUrl(url) {
  if (!url) return false;
  if (/\.(mp4|webm|ogg|m3u8)(\?.*)?$/i.test(url)) return true;
  if (/amazonaws\.com|s3\./i.test(url) && !/youtube\.com|youtu\.be/i.test(url)) return true;
  return false;
}

function getDefaultSourceRect() {
  if (typeof window === 'undefined') {
    return { left: 400, top: 150, width: 280, height: 420 };
  }
  const w = Math.min(280, window.innerWidth * 0.6);
  const h = w * 1.5;
  return {
    left: (window.innerWidth - w) / 2,
    top: (window.innerHeight - h) / 2,
    width: w,
    height: h,
  };
}

function getTargetScreenRect() {
  if (typeof window === 'undefined') {
    return { left: 100, top: 80, width: 960, height: 540 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobile = vw < 640;
  // Reserve ~92px below screen for cinematic action bar on desktop
  const maxW = isMobile ? vw - 24 : Math.min(vw * 0.88, 1220);
  const maxH = isMobile ? vh * 0.56 : Math.max(320, vh - 170);
  const width = Math.min(maxW, maxH * (16 / 9));
  const height = width * (9 / 16);
  const topOffset = isMobile ? (vh - height) / 2 - 24 : Math.max(48, (vh - height - 76) / 2);
  return {
    left: (vw - width) / 2,
    top: topOffset,
    width,
    height,
  };
}

export function CinemaPortalProvider({ children }) {
  const navigate = useNavigate();

  // State machine: 'idle' | 'opening' | 'open' | 'closing'
  const [status, setStatus] = useState('idle');
  const [payload, setPayload] = useState(null); // { movie, trailerUrl, posterUrl, theme }
  const [playerMounted, setPlayerMounted] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [mediaRetryKey, setMediaRetryKey] = useState(0);
  const [slowMo, setSlowMo] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);

  const statusRef = useRef('idle');
  const progressRef = useRef(0);
  const rafRef = useRef(null);
  const sourceElRef = useRef(null);
  const sourceRectRef = useRef(getDefaultSourceRect());
  const previousFocusRef = useRef(null);

  // DOM refs for 60fps compositor updates without React re-renders
  const backdropRef = useRef(null);
  const midgroundLeftRef = useRef(null);
  const midgroundRightRef = useRef(null);
  const foregroundRef = useRef(null);
  const screenHaloRef = useRef(null);
  const floorGlowRef = useRef(null);
  const frameRef = useRef(null);
  const posterLayerRef = useRef(null);
  const closeWrapRef = useRef(null);
  const actionBarRef = useRef(null);
  const closeBtnRef = useRef(null);

  const debugEnabled =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (window.location.search.includes('debugMotion=1') ||
      (() => {
        try {
          return localStorage.getItem('ute_debug_motion') === '1';
        } catch {
          return false;
        }
      })());

  const setPortalCssProgress = useCallback((p) => {
    const scope = document.querySelector('.ute-customer-scope');
    if (scope) {
      scope.style.setProperty('--cinema-portal-p', p.toFixed(4));
    }
  }, []);

  const applyFrame = useCallback(
    (p) => {
      progressRef.current = p;
      setPortalCssProgress(p);

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const isMobile = vw < 640;
      const src = sourceRectRef.current;
      const dst = getTargetScreenRect();

      const x = lerp(src.left, dst.left, p);
      const y = lerp(src.top, dst.top, p);
      const w = lerp(src.width, dst.width, p);
      const h = lerp(src.height, dst.height, p);
      const radius = lerp(12, 4, p);

      const rotY = isMobile ? 0 : lerp(-8, 0, Math.min(1, p * 1.2));
      const rotX = isMobile ? 0 : lerp(2.5, 0, Math.min(1, p * 1.2));

      if (backdropRef.current) {
        backdropRef.current.style.opacity = Math.min(1, p * 1.35).toFixed(3);
      }

      if (midgroundLeftRef.current && midgroundRightRef.current && !isMobile) {
        const midMove = p * 140;
        const midScale = 1 + p * 0.24;
        const midOp = Math.min(0.85, p * 1.25);
        midgroundLeftRef.current.style.transform = `translate3d(${-midMove.toFixed(1)}px, 0, 0) scale(${midScale.toFixed(3)})`;
        midgroundLeftRef.current.style.opacity = midOp.toFixed(3);
        midgroundRightRef.current.style.transform = `translate3d(${midMove.toFixed(1)}px, 0, 0) scale(${midScale.toFixed(3)})`;
        midgroundRightRef.current.style.opacity = midOp.toFixed(3);
      }

      if (foregroundRef.current && !isMobile) {
        const fgScale = 1 + p * 0.85;
        const fgOp = Math.sin(p * Math.PI) * 0.5;
        foregroundRef.current.style.transform = `scale(${fgScale.toFixed(3)})`;
        foregroundRef.current.style.opacity = fgOp.toFixed(3);
      }

      if (screenHaloRef.current) {
        const haloOp = p < 0.25 ? 0 : Math.min(0.85, (p - 0.25) / 0.75);
        screenHaloRef.current.style.opacity = haloOp.toFixed(3);
      }

      if (floorGlowRef.current) {
        const floorOp = p < 0.4 ? 0 : Math.min(0.75, (p - 0.4) / 0.6);
        floorGlowRef.current.style.opacity = floorOp.toFixed(3);
      }

      if (frameRef.current) {
        frameRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) perspective(1200px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`;
        frameRef.current.style.width = `${w.toFixed(1)}px`;
        frameRef.current.style.height = `${h.toFixed(1)}px`;
        frameRef.current.style.borderRadius = `${radius.toFixed(1)}px`;
      }

      if (closeWrapRef.current) {
        const ctrlOp = p < 0.7 ? 0 : Math.min(1, (p - 0.7) / 0.3);
        closeWrapRef.current.style.opacity = ctrlOp.toFixed(3);
      }

      if (actionBarRef.current) {
        const barP = p < 0.75 ? 0 : Math.min(1, (p - 0.75) / 0.25);
        actionBarRef.current.style.opacity = barP.toFixed(3);
        actionBarRef.current.style.transform = `translate3d(0, ${((1 - barP) * 18).toFixed(1)}px, 0)`;
      }
    },
    [setPortalCssProgress]
  );

  // Synchronously position frame at p=0 on initial opening mount to prevent 1-frame flash
  useLayoutEffect(() => {
    if (status === 'opening' && progressRef.current === 0) {
      applyFrame(0);
    }
  }, [status, applyFrame]);

  const runTimeline = useCallback(
    (target, durationMs, onComplete) => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const startP = progressRef.current;
      const startTime = performance.now();

      const step = (now) => {
        const raw = Math.min(1, (now - startTime) / durationMs);
        const eased = easeInOutSine(raw);
        const current = lerp(startP, target, eased);
        applyFrame(current);

        if (debugEnabled) {
          setScrubValue(Math.round(current * 100));
        }

        if (target === 1 && current >= 0.78) {
          setPlayerMounted(true);
        }

        if (raw < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          applyFrame(target);
          rafRef.current = null;
          onComplete?.();
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [applyFrame, debugEnabled]
  );

  const openPortal = useCallback(
    ({ movie, sourceEl, trailerUrl, theme }) => {
      if (!movie && !trailerUrl) return;

      previousFocusRef.current = document.activeElement;
      sourceElRef.current = sourceEl || null;

      if (sourceEl && typeof sourceEl.getBoundingClientRect === 'function') {
        const rect = sourceEl.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          sourceRectRef.current = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
          sourceEl.style.opacity = '0';
        } else {
          sourceRectRef.current = getDefaultSourceRect();
        }
      } else {
        sourceRectRef.current = getDefaultSourceRect();
      }

      const posterUrl = safeUrl(movie?.posterUrl);
      const resolvedUrl = trailerUrl || movie?.trailerUrl || '';

      progressRef.current = 0;
      setPlayerMounted(false);
      setMediaLoaded(false);
      setVideoError(false);
      setMediaRetryKey(0);
      setPayload({
        movie: movie || { title: 'Trailer' },
        trailerUrl: resolvedUrl,
        posterUrl,
        theme: theme || DEFAULT_POSTER_THEME,
      });

      if (posterUrl && !theme) {
        extractPosterTheme(posterUrl).then((extracted) => {
          setPayload((prev) => (prev ? { ...prev, theme: extracted } : prev));
        });
      }

      statusRef.current = 'opening';
      setStatus('opening');
      document.body.style.overflow = 'hidden';

      const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
      const duration = slowMo ? 2800 : isMobile ? 850 : 1500;

      requestAnimationFrame(() => {
        applyFrame(progressRef.current);
        runTimeline(1, duration, () => {
          statusRef.current = 'open';
          setStatus('open');
          setPlayerMounted(true);
          closeBtnRef.current?.focus();
        });
      });
    },
    [applyFrame, runTimeline, slowMo]
  );

  const closePortal = useCallback(
    (onClosed) => {
      if (statusRef.current === 'idle' || statusRef.current === 'closing') return;

      // Immediately stop & unmount video player so audio stops cleanly
      setPlayerMounted(false);
      setMediaLoaded(false);
      statusRef.current = 'closing';
      setStatus('closing');

      if (sourceElRef.current && document.body.contains(sourceElRef.current)) {
        const rect = sourceElRef.current.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          sourceRectRef.current = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
        }
      }

      const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
      const remainingRatio = Math.max(0.25, progressRef.current);
      const duration = (slowMo ? 2200 : isMobile ? 700 : 1100) * remainingRatio;

      runTimeline(0, duration, () => {
        if (sourceElRef.current) {
          sourceElRef.current.style.opacity = '';
          sourceElRef.current = null;
        }
        setPortalCssProgress(0);
        document.body.style.overflow = '';
        statusRef.current = 'idle';
        setStatus('idle');
        setPayload(null);

        if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
          previousFocusRef.current.focus();
        }
        onClosed?.();
      });
    },
    [runTimeline, setPortalCssProgress, slowMo]
  );

  // Safety reveal fallback for cross-origin iframes if onLoad delays
  useEffect(() => {
    if (!playerMounted || mediaLoaded || videoError) return undefined;
    const t = setTimeout(() => setMediaLoaded(true), 1800);
    return () => clearTimeout(t);
  }, [playerMounted, mediaLoaded, videoError]);

  // Keyboard Escape
  useEffect(() => {
    if (status === 'idle') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePortal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, closePortal]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      document.body.style.overflow = '';
      setPortalCssProgress(0);
    };
  }, [setPortalCssProgress]);

  const handleScrub = (val) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const num = Number(val);
    setScrubValue(num);
    const p = num / 100;
    applyFrame(p);
    setPlayerMounted(p >= 0.85);
    if (p < 0.85) setMediaLoaded(false);
  };

  const embedUrl = getYoutubeEmbed(payload?.trailerUrl);
  const isDirectVideo = isDirectStreamUrl(payload?.trailerUrl);
  const hasPlayableSource = Boolean(embedUrl || isDirectVideo);
  const activeTheme = payload?.theme || DEFAULT_POSTER_THEME;

  return (
    <CinemaPortalContext.Provider value={{ openPortal, closePortal, status }}>
      {children}

      {status !== 'idle' && payload && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Cinema Portal: ${payload.movie?.title || 'Trailer'}`}
          className="fixed inset-0 z-[80] overflow-hidden"
        >
          {/* Background Space Layer (Warm Graphite + Extracted Poster Ambient Light) */}
          <div
            ref={backdropRef}
            onClick={() => closePortal()}
            className="absolute inset-0 cursor-pointer"
            style={{
              opacity: 0,
              background: `radial-gradient(ellipse 78% 68% at 50% 45%, ${activeTheme.ambient}, transparent 74%), #070709`,
            }}
          />

          {/* Architectural Left & Right Perspective Planes */}
          <div
            ref={midgroundLeftRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-[4%] top-[10%] bottom-[12%] w-44 border-l border-white/10"
            style={{
              opacity: 0,
              background: `linear-gradient(90deg, ${activeTheme.ambientSoft}, transparent)`,
            }}
          />
          <div
            ref={midgroundRightRef}
            aria-hidden="true"
            className="pointer-events-none absolute right-[4%] top-[10%] bottom-[12%] w-44 border-r border-white/10"
            style={{
              opacity: 0,
              background: `linear-gradient(-90deg, ${activeTheme.ambientSoft}, transparent)`,
            }}
          />

          {/* Rear Screen Halo & Floor Reflection */}
          <div
            ref={screenHaloRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[12%] top-[14%] bottom-[22%] rounded-full blur-3xl"
            style={{
              opacity: 0,
              background: `radial-gradient(circle at 50% 50%, ${activeTheme.ambient}, transparent 72%)`,
            }}
          />
          <div
            ref={floorGlowRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[10%] bottom-0 h-32"
            style={{
              opacity: 0,
              background: `radial-gradient(ellipse 65% 85% at 50% 100%, ${activeTheme.ambientSoft}, transparent 75%)`,
            }}
          />

          {/* Foreground Camera Matte Pass-by */}
          <div
            ref={foregroundRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 border border-white/12 rounded-2xl"
            style={{ opacity: 0 }}
          />

          {/* Shared-Element Morphing Architectural Screen */}
          <div
            ref={frameRef}
            onClick={(e) => e.stopPropagation()}
            className="fixed top-0 left-0 overflow-hidden shadow-[0_36px_110px_rgba(0,0,0,0.92)] ring-1 ring-white/10 will-change-transform"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${activeTheme.dominant}, ${activeTheme.secondary} 70%, #09090b 100%)`,
            }}
          >
            {/* Video Player Layer (Mounted in parallel during Screen Formation; fades in once ready) */}
            {playerMounted && (
              <div
                className={`absolute inset-0 bg-black transition-opacity duration-300 ${
                  mediaLoaded || !hasPlayableSource || videoError ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {embedUrl && !videoError ? (
                  <iframe
                    key={`yt-${mediaRetryKey}`}
                    className="w-full h-full"
                    src={embedUrl}
                    title={`Trailer ${payload.movie?.title}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    onLoad={() => setMediaLoaded(true)}
                    onError={() => setVideoError(true)}
                  />
                ) : isDirectVideo && !videoError ? (
                  <video
                    key={`s3-${mediaRetryKey}`}
                    src={payload.trailerUrl}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain"
                    onCanPlay={() => setMediaLoaded(true)}
                    onError={async () => {
                      if (payload.movie?.trailerMediaAssetId && mediaRetryKey < 1) {
                        try {
                          const refreshed = await mediaLibraryApi.getPublicMediaUrl(payload.movie.trailerMediaAssetId);
                          if (refreshed?.url) {
                            setPayload((p) => (p ? { ...p, trailerUrl: refreshed.url } : p));
                            setMediaRetryKey((k) => k + 1);
                            return;
                          }
                        } catch {
                          // fall through to error state
                        }
                      }
                      setVideoError(true);
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-[#0c0b0e]">
                    <Film className="w-10 h-10 text-[#D71932]" />
                    <p className="text-base font-semibold text-[#F5F3EF]">
                      {payload.movie?.title}
                    </p>
                    <p className="text-xs text-[#A1A1AA] max-w-md">
                      {videoError
                        ? 'Video trailer không thể phát hoặc liên kết đã hết hạn.'
                        : 'Phim này hiện chưa có liên kết trailer khả dụng.'}
                    </p>
                    {videoError && (
                      <button
                        type="button"
                        onClick={() => {
                          setVideoError(false);
                          setMediaLoaded(false);
                          setMediaRetryKey((k) => k + 1);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-[#F5F3EF] transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Thử phát lại
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Real Poster Layer (Kept visible until player is ready — never stretched) */}
            <div
              ref={posterLayerRef}
              className={`absolute inset-0 flex items-center justify-center pointer-events-none transition-opacity duration-300 ${
                playerMounted && (mediaLoaded || videoError || !hasPlayableSource)
                  ? 'opacity-0'
                  : 'opacity-100'
              }`}
            >
              {payload.posterUrl ? (
                <img
                  src={payload.posterUrl}
                  alt={payload.movie?.title || 'Poster'}
                  className="h-full w-auto max-w-full object-contain shadow-2xl"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#141316]">
                  <Play className="w-10 h-10 text-[#D71932]" />
                </div>
              )}

              {playerMounted && hasPlayableSource && !mediaLoaded && !videoError && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/70 border border-white/15 text-[11px] text-[#F5F3EF] backdrop-blur-md">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D71932]" />
                  <span>Đang chuẩn bị màn chiếu…</span>
                </div>
              )}
            </div>
          </div>

          {/* Top-Right Subtle Close Trigger */}
          <div
            ref={closeWrapRef}
            className="pointer-events-none fixed top-4 right-4 sm:top-6 sm:right-6 z-20"
            style={{ opacity: 0 }}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => closePortal()}
              aria-label="Đóng Cinema Portal"
              className="pointer-events-auto w-10 h-10 rounded-full bg-white/10 hover:bg-[#D71932] border border-white/15 text-[#F5F3EF] flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Bottom Cinematic Action Bar (Below 16:9 Screen — never covers player controls) */}
          <div
            ref={actionBarRef}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-0 bottom-4 sm:bottom-6 z-20 px-4 flex justify-center pointer-events-none"
            style={{ opacity: 0 }}
          >
            <div className="pointer-events-auto w-full max-w-4xl flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 rounded-xl bg-[#101014]/80 border border-white/10 backdrop-blur-md">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F3EF] truncate">
                  {payload.movie?.title || 'Trailer'}
                </p>
                {(payload.movie?.duration || payload.movie?.ageRating) && (
                  <p className="text-[11px] text-[#A1A1AA] truncate">
                    {[
                      payload.movie?.duration ? `${payload.movie.duration} phút` : null,
                      payload.movie?.ageRating || null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => closePortal()}
                  className="px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-[#F5F3EF] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại</span>
                </button>
                {payload.movie?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = payload.movie.id;
                      closePortal(() => navigate(`/movies/${targetId}#showtimes`));
                    }}
                    className="px-4 py-2 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shadow-lg"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Đặt vé</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* DEV-ONLY Motion Debug Bar (Only shown when ?debugMotion=1 or localStorage ute_debug_motion=1) */}
          {debugEnabled && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed bottom-4 left-4 z-30 bg-[#101014]/90 border border-white/15 rounded-xl px-3.5 py-2 flex items-center gap-3 text-[11px] text-[#A1A1AA] backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setSlowMo((s) => !s)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded font-mono-code cursor-pointer ${
                  slowMo ? 'bg-[#D71932] text-white' : 'bg-white/8 text-[#F5F3EF]'
                }`}
              >
                <Gauge className="w-3 h-3" />
                {slowMo ? 'Slow 2.8s' : '1x 1.5s'}
              </button>
              <label className="flex items-center gap-2 font-mono-code">
                <span>{scrubValue}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scrubValue}
                  onChange={(e) => handleScrub(e.target.value)}
                  className="w-28 accent-[#D71932]"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </CinemaPortalContext.Provider>
  );
}
