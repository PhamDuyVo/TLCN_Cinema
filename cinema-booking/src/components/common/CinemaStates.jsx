import { RotateCcw, Film } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Converts raw technical HTTP / Axios / network errors into friendly Vietnamese messages
 * so customers never see internal status codes or stack strings.
 */
export function toFriendlyError(raw) {
  const msg = String(raw || '').trim();
  if (!msg) return 'Hệ thống đang tạm gián đoạn kết nối. Vui lòng thử lại sau giây lát.';
  const lower = msg.toLowerCase();
  if (
    lower.includes('status code') ||
    lower.includes('network error') ||
    lower.includes('axios') ||
    lower.includes('timeout') ||
    lower.includes('econn') ||
    lower.includes('failed to fetch') ||
    lower.includes('internal server error')
  ) {
    return 'Không thể kết nối đến máy chủ rạp chiếu lúc này. Vui lòng thử lại sau giây lát.';
  }
  return msg;
}

export function CinemaErrorState({
  title = 'Kết nối tạm thời gián đoạn',
  message,
  onRetry,
  actionLabel = 'Thử lại',
}) {
  return (
    <div
      role="alert"
      className="max-w-lg mx-auto my-8 px-6 py-10 rounded-2xl bg-[#17171C] border border-white/10 text-center"
    >
      <svg
        viewBox="0 0 80 80"
        className="w-16 h-16 mx-auto mb-4 text-[#D71932]"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="40" cy="40" r="30" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.35" />
        <circle cx="40" cy="40" r="9" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="40" cy="21" r="4" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.6" />
        <circle cx="40" cy="59" r="4" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.6" />
        <circle cx="21" cy="40" r="4" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.6" />
        <circle cx="59" cy="40" r="4" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.6" />
        <path d="M22 58L58 22" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      <h3 className="text-base font-semibold text-[#F5F3EF]">{title}</h3>
      <p className="text-sm text-[#A1A1AA] mt-2 leading-relaxed">
        {toFriendlyError(message)}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function CinemaEmptyState({
  title = 'Chưa có nội dung phù hợp',
  description = 'Vui lòng thử lại với bộ lọc khác hoặc quay lại sau.',
  ctaLabel,
  ctaTo,
  onReset,
}) {
  return (
    <div className="px-6 py-14 rounded-2xl bg-[#101014] border border-white/8 text-center">
      <svg
        viewBox="0 0 88 64"
        className="w-16 h-12 mx-auto mb-4 text-[#A1A1AA]"
        fill="none"
        aria-hidden="true"
      >
        <rect x="6" y="8" width="76" height="48" rx="6" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.45" />
        <path d="M16 8V56M72 8V56" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
        <path d="M37 25L53 32L37 39V25Z" stroke="#D71932" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <h3 className="text-base font-semibold text-[#F5F3EF]">{title}</h3>
      <p className="text-sm text-[#A1A1AA] mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {(ctaTo || onReset) && (
        <div className="mt-5 flex justify-center gap-3">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="px-4 py-2 rounded-lg bg-[#17171C] hover:bg-[#1E1E25] border border-white/10 text-xs font-medium text-[#F5F3EF] transition cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          )}
          {ctaTo && (
            <Link
              to={ctaTo}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold transition"
            >
              <Film className="w-3.5 h-3.5" />
              {ctaLabel || 'Khám phá phim'}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function MovieGridSkeleton({ count = 5 }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="space-y-3">
          <div className="aspect-[2/3] w-full rounded-xl bg-[#17171C] border border-white/5" />
          <div className="h-4 w-3/4 rounded bg-[#17171C]" />
          <div className="h-3 w-1/2 rounded bg-[#17171C]" />
        </div>
      ))}
    </div>
  );
}

export function RouteTransitionSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang chuẩn bị nội dung"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8"
    >
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <div className="flex-1 space-y-4 w-full">
          <div className="h-3 w-28 rounded-full bg-white/10" />
          <div className="h-10 w-3/4 max-w-md rounded-xl bg-white/10" />
          <div className="h-4 w-full max-w-lg rounded bg-white/5" />
          <div className="h-4 w-2/3 max-w-sm rounded bg-white/5" />
        </div>
        <div className="w-44 aspect-[2/3] rounded-xl bg-[#17171C] border border-white/5 shrink-0 hidden md:block" />
      </div>
      <MovieGridSkeleton count={5} />
    </div>
  );
}
