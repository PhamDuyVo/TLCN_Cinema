import { motion } from 'framer-motion';
import { Camera, Film, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { CINEMA_EASE } from '../common/CinemaMotion';

export default function DigitalMembershipCard({
  user,
  stats,
  onEditAvatar,
  compact = false,
}) {
  const fullName = user?.fullName || user?.full_name || 'Thành viên UTE Cinema';
  const email = user?.email || '';
  const memberCode = user?.memberCode || 'UTE-CIN-MEMBER';
  const avatarUrl = user?.avatarUrl;
  const authProvider = (user?.authProvider || 'LOCAL').toUpperCase();
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).getFullYear()
    : new Date().getFullYear();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: CINEMA_EASE }}
      className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#191920] via-[#101014] to-[#1A0D12] p-5 sm:p-6 shadow-2xl group transform-gpu"
    >
      {/* Ambient cinematic light sweep */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#D71932]/15 blur-3xl group-hover:bg-[#D71932]/25 transition-colors duration-700"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 bg-[linear-gradient(115deg,transparent_25%,rgba(255,255,255,0.06)_48%,transparent_72%)]"
      />

      <div className="relative z-10 flex flex-col justify-between gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <motion.div
                layoutId="my-cinema-avatar"
                className={`${compact ? 'w-14 h-14' : 'w-16 h-16 sm:w-18 sm:h-18'} rounded-2xl overflow-hidden border border-white/20 bg-[#141419] flex items-center justify-center shadow-lg`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xl font-bold text-[#D71932]">
                    {fullName.charAt(0).toUpperCase()}
                  </span>
                )}
              </motion.div>
              {onEditAvatar && (
                <button
                  type="button"
                  onClick={onEditAvatar}
                  title="Đổi ảnh đại diện"
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#D71932] hover:bg-[#b8152b] text-white border-2 border-[#101014] flex items-center justify-center shadow-md transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#D71932] font-semibold">
                  UTE Cinema Pass
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-white/8 text-[#A1A1AA] border border-white/10">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  {authProvider === 'GOOGLE' ? 'Google ID' : 'Thành viên'}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#F5F3EF] truncate mt-1">
                {fullName}
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">{email}</p>
            </div>
          </div>

          <div className="hidden sm:flex flex-col items-end text-right shrink-0">
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#71717A]">
              Thành viên từ
            </span>
            <span className="text-sm font-mono-code font-semibold text-[#F5F3EF] mt-0.5">
              {memberSince}
            </span>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#71717A]">
              Mã thẻ thành viên
            </p>
            <p className="text-sm sm:text-base font-mono-code font-semibold tracking-widest text-[#F5F3EF] mt-0.5">
              {memberCode}
            </p>
          </div>

          {stats && (
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5 text-[#F5F3EF]">
                <Ticket className="w-3.5 h-3.5 text-[#D71932]" />
                <span className="font-semibold">{stats.totalTickets ?? 0}</span>
                <span className="text-[#71717A]">vé</span>
              </div>
              <div className="flex items-center gap-1.5 text-[#F5F3EF]">
                <Film className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-semibold">{stats.distinctMoviesWatched ?? 0}</span>
                <span className="text-[#71717A]">phim</span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[#F5F3EF]">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span className="font-semibold">{stats.distinctCinemasVisited ?? 0}</span>
                <span className="text-[#71717A]">rạp</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
