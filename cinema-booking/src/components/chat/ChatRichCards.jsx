import { Bookmark, Check, Clock, Copy, Film, MapPin, Play, Ticket, Utensils } from 'lucide-react';
import { safeUrl } from '../../utils/booking';

function ActionButton({ action, onAction, isWishlisted }) {
  const isPrimary = action.type === 'BOOK_SHOWTIME';
  const movieId = action.payload?.movieId;
  const saved = action.type === 'ADD_WATCHLIST' && movieId && isWishlisted?.(movieId);

  const icon = (() => {
    switch (action.type) {
      case 'OPEN_TRAILER':
        return <Play className="w-3 h-3" />;
      case 'ADD_WATCHLIST':
        return saved ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />;
      case 'COPY_VOUCHER':
        return <Copy className="w-3 h-3" />;
      case 'BOOK_SHOWTIME':
        return <Ticket className="w-3 h-3" />;
      default:
        return null;
    }
  })();

  return (
    <button
      type="button"
      onClick={() => onAction(action)}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
        isPrimary
          ? 'bg-[#D71932] hover:bg-[#E52840] text-white shadow-sm'
          : saved
          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
          : 'bg-white/8 hover:bg-white/14 text-[#F5F3EF] border border-white/12'
      }`}
    >
      {icon}
      <span>{saved ? 'Đã lưu' : action.label}</span>
    </button>
  );
}

function KindIcon({ kind }) {
  switch (kind) {
    case 'SHOWTIME':
      return <Clock className="w-4 h-4 text-[#D71932]" />;
    case 'CINEMA':
      return <MapPin className="w-4 h-4 text-[#D71932]" />;
    case 'PROMOTION':
      return <Ticket className="w-4 h-4 text-amber-400" />;
    case 'COMBO':
      return <Utensils className="w-4 h-4 text-amber-300" />;
    case 'BOOKING':
      return <Ticket className="w-4 h-4 text-emerald-400" />;
    default:
      return <Film className="w-4 h-4 text-[#D71932]" />;
  }
}

export default function ChatRichCards({ cards = [], onAction, isWishlisted }) {
  if (!Array.isArray(cards) || cards.length === 0) return null;

  return (
    <div className="mt-2.5 space-y-2">
      {cards.map((card, idx) => {
        const poster = safeUrl(card.imageUrl);
        const isPromo = card.kind === 'PROMOTION';
        return (
          <div
            key={`${card.kind}-${card.title}-${idx}`}
            className="rounded-xl bg-[#202126] border border-white/12 p-2.5 transition hover:border-white/22"
          >
            <div className="flex gap-2.5 items-start">
              {poster ? (
                <img
                  src={poster}
                  alt={card.title}
                  loading="lazy"
                  className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white/10 bg-[#17181B]"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-[#292A30] border border-white/10 flex items-center justify-center shrink-0">
                  <KindIcon kind={card.kind} />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h4
                    className={`text-xs font-semibold text-[#F5F3EF] leading-snug line-clamp-2 ${
                      isPromo ? 'font-mono-code tracking-wide text-amber-300' : ''
                    }`}
                  >
                    {card.title}
                  </h4>
                  {card.badge && (
                    <span className="shrink-0 rounded-md bg-[#D71932]/18 border border-[#D71932]/35 px-1.5 py-0.5 text-[10px] font-semibold text-[#F5F3EF]">
                      {card.badge}
                    </span>
                  )}
                </div>

                {card.subtitle && (
                  <p className="text-[11px] text-[#C0B9B0] mt-0.5 line-clamp-2 leading-relaxed">
                    {card.subtitle}
                  </p>
                )}

                {Array.isArray(card.meta) && card.meta.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {card.meta.filter(Boolean).map((m, mIdx) => (
                      <span
                        key={mIdx}
                        className="text-[10px] text-[#AAA49D] bg-white/5 border border-white/8 rounded px-1.5 py-0.5"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}

                {Array.isArray(card.actions) && card.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {card.actions.map((act, aIdx) => (
                      <ActionButton
                        key={`${act.type}-${aIdx}`}
                        action={act}
                        onAction={onAction}
                        isWishlisted={isWishlisted}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
