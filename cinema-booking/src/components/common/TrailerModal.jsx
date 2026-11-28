import { useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, Film, Play } from 'lucide-react';
import { CINEMA_EASE } from './CinemaMotion';

export default function TrailerModal({ isOpen, onClose, trailerUrl, movieTitle }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (!isOpen) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && dialogRef.current) {
        const controls = [...dialogRef.current.querySelectorAll('button:not([disabled]), a[href], iframe, video[controls], [tabindex]:not([tabindex="-1"])')];
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  const getYoutubeEmbed = (url) => {
    if (!url) return null;
    const match = url.match(
      /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
    );
    return match ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&rel=0` : null;
  };

  const embedUrl = getYoutubeEmbed(trailerUrl);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialogRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-md flex items-center justify-center p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={`Trailer ${movieTitle || ''}`}
        >
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(42% 0 42% 0)' }}
            animate={{ opacity: 1, clipPath: 'inset(0% 0 0% 0)' }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(42% 0 42% 0)' }}
            transition={{ duration: reducedMotion ? 0.1 : 0.32, ease: CINEMA_EASE }}
            className="relative w-full max-w-5xl bg-[#202126] border border-white/12 rounded-xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#17171C] border-b border-white/8">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#D71932]/15 text-[#D71932] flex items-center justify-center shrink-0">
                  <Play className="w-3.5 h-3.5 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm text-[#F5F3EF] truncate">
                    {movieTitle || 'Official Trailer'}
                  </h3>
                  <span className="text-[11px] text-[#71717A]">UTE Cinema Trailer</span>
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-[#D71932] text-[#A1A1AA] hover:text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Đóng trailer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Video Player Container */}
            <div className="relative aspect-video w-full bg-black flex items-center justify-center">
              {embedUrl ? (
                <iframe
                  className="w-full h-full"
                  src={embedUrl}
                  title={`Trailer ${movieTitle}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : trailerUrl && (trailerUrl.endsWith('.mp4') || trailerUrl.endsWith('.webm')) ? (
                <video src={trailerUrl} controls autoPlay className="w-full h-full" />
              ) : (
                <div className="text-center p-8 text-[#A1A1AA] space-y-3">
                  <Film className="w-10 h-10 text-[#D71932] mx-auto" />
                  <p className="text-sm font-medium text-[#F5F3EF]">{movieTitle}</p>
                  <p className="text-xs text-[#71717A] max-w-md mx-auto">
                    Trailer của phim hiện chưa khả dụng để phát trực tiếp. Vui lòng xem thông tin chi tiết và lịch chiếu phim.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
