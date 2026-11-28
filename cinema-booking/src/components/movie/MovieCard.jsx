import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDate } from '../../utils/format';
import { safeUrl } from '../../utils/booking';
import { PosterTiltStage } from '../common/CinemaMotion';
import { useCinemaPortal } from '../common/CinemaPortal';
import useAuth from '../../hooks/useAuth';
import { useWatchlist } from '../../context/WatchlistContext';
import { Play, Ticket, Clock, Film, Heart } from 'lucide-react';

export default function MovieCard({ movie, onWatchTrailer, variant = 'default' }) {
  const [imageError, setImageError] = useState(false);
  const posterBoxRef = useRef(null);
  const { openPortal } = useCinemaPortal();
  const { user } = useAuth();
  const { isWishlisted, toggleWatchlist } = useWatchlist();
  const navigate = useNavigate();
  const wishlisted = isWishlisted(movie?.id);

  const handleOpenDetail = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const rect = posterBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10) return;
    e.preventDefault();
    navigate(`/movies/${movie.id}`, {
      state: {
        discoveryPoster: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
      },
    });
  };

  const getAgeBadgeStyle = (rating) => {
    switch ((rating || '').toUpperCase()) {
      case 'P':
        return 'bg-emerald-600/90 text-white';
      case 'K':
        return 'bg-sky-600/90 text-white';
      case 'T13':
      case 'C13':
        return 'bg-amber-600/90 text-white';
      case 'T16':
      case 'C16':
        return 'bg-orange-600/90 text-white';
      case 'T18':
      case 'C18':
        return 'bg-[#D71932] text-white';
      default:
        return 'bg-zinc-800/90 text-zinc-200';
    }
  };

  const posterSrc = !imageError && safeUrl(movie?.posterUrl) ? safeUrl(movie.posterUrl) : '';
  const isCompact = variant === 'compact';

  const handleTriggerTrailer = (e) => {
    e?.stopPropagation?.();
    if (onWatchTrailer) {
      onWatchTrailer(movie.trailerUrl, movie.title, posterBoxRef.current, movie);
    } else {
      openPortal({ movie, trailerUrl: movie.trailerUrl, sourceEl: posterBoxRef.current });
    }
  };

  return (
    <article className="group flex flex-col">
      {/* Poster with 3D Interactive Tilt & Projector Sheen */}
      <PosterTiltStage>
        <div
          ref={posterBoxRef}
          className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#17171C] border border-white/8 group-hover:border-white/20 transition-colors duration-300 cursor-pointer"
        >
          {posterSrc ? (
            <img
              src={posterSrc}
              alt={movie.title}
              loading="lazy"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-[#141316] text-[#71717A] gap-2">
              <Film className="w-8 h-8 opacity-40" />
              <span className="text-[11px]">Poster chưa cập nhật</span>
            </div>
          )}
          <Link to={`/movies/${movie.id}`} onClick={handleOpenDetail} aria-label={`Xem chi tiết phim ${movie.title}`}
            className="absolute inset-0 z-10 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white" />

          {/* Top subtle gradient & Age badge */}
          <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
          <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 pointer-events-none">
            {movie.ageRating && (
              <span
                className={`text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded ${getAgeBadgeStyle(
                  movie.ageRating
                )}`}
              >
                {movie.ageRating}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!user) {
                navigate('/login');
                return;
              }
              toggleWatchlist(movie.id).catch(() => {});
            }}
            aria-label={wishlisted ? `Bỏ lưu ${movie.title}` : `Lưu ${movie.title} vào My Cinema`}
            className={`absolute top-3 right-3 z-20 w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              wishlisted
                ? 'bg-[#D71932]/90 border-[#D71932] text-white'
                : 'bg-black/50 border-white/15 text-[#F5F3EF]/85 hover:bg-black/75 opacity-0 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
          </button>

          {/* Hover Reveal Action Scrim (Desktop) */}
          <div className="absolute z-20 inset-x-0 bottom-0 p-3.5 pt-14 bg-gradient-to-t from-[#09090B] via-[#09090B]/85 to-transparent opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-events-none transition-opacity duration-300 flex flex-col gap-2">
            <div className="text-[11px] text-[#A1A1AA] line-clamp-1">
              {movie.genres?.length ? movie.genres.slice(0, 2).join(' · ') : 'Điện ảnh chiếu rạp'}
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              {movie.trailerUrl && (
                <button
                  type="button"
                  onClick={handleTriggerTrailer}
                  className="px-3 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-[#F5F3EF] text-xs font-medium flex items-center justify-center gap-1.5 backdrop-blur-sm transition cursor-pointer"
                  aria-label={`Xem trailer ${movie.title}`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Trailer</span>
                </button>
              )}
              <Link
                to={`/movies/${movie.id}#showtimes`}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 py-2 px-3 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Đặt vé</span>
              </Link>
            </div>
          </div>
        </div>
      </PosterTiltStage>

      {/* Clean Editorial Caption Below Poster */}
      <div className="pt-3 flex-1 flex flex-col justify-between gap-2">
        <div>
          <Link
            to={`/movies/${movie.id}`}
            className="block font-semibold text-sm text-[#F5F3EF] group-hover:text-white transition-colors line-clamp-1 leading-snug"
            title={movie.title}
          >
            {movie.title}
          </Link>

          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] mt-1">
            {movie.durationMinutes != null && (
              <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                <Clock className="w-3 h-3 text-[#71717A]" />
                {movie.durationMinutes}&apos;
              </span>
            )}
            {movie.durationMinutes != null && movie.releaseDate && (
              <span className="text-[#71717A]">·</span>
            )}
            {movie.releaseDate && (
              <span className="text-[11px] text-[#71717A]">{formatDate(movie.releaseDate)}</span>
            )}
          </div>
        </div>

        {/* Touch/Mobile Quick Actions (hidden on desktop hover devices where overlay handles it) */}
        {!isCompact && (
          <div className="flex sm:hidden items-center gap-2 pt-1">
            {movie.trailerUrl && (
              <button
                type="button"
                onClick={handleTriggerTrailer}
                className="px-2.5 py-1.5 rounded-lg bg-[#17171C] border border-white/10 text-[#F5F3EF] text-[11px] font-medium inline-flex items-center gap-1"
              >
                <Play className="w-3 h-3 fill-current" /> Trailer
              </button>
            )}
            <Link
              to={`/movies/${movie.id}#showtimes`}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#D71932] text-white text-[11px] font-semibold text-center"
            >
              Đặt vé
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
