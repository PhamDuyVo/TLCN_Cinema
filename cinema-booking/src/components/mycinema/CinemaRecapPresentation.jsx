import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Clock, Film, MapPin, Sparkles, Ticket } from 'lucide-react';
import { CINEMA_EASE } from '../common/CinemaMotion';
import { formatCurrency } from '../../utils/format';

export default function CinemaRecapPresentation({ recap }) {
  const [chapter, setChapter] = useState(0);

  if (!recap || !recap.hasData) {
    return (
      <div className="rounded-2xl bg-[#101014] border border-white/10 p-8 sm:p-12 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#D71932]/15 text-[#D71932] flex items-center justify-center mx-auto">
          <Sparkles className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-bold text-[#F5F3EF]">Cinema Recap chưa sẵn sàng</h3>
        <p className="text-xs sm:text-sm text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
          Khi bạn hoàn tất những suất chiếu đầu tiên tại UTE Cinema, hành trình tổng kết điện ảnh cá nhân sẽ tự động được dệt nên từ dữ liệu vé thực tế của bạn.
        </p>
        <Link
          to="/movies"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition"
        >
          <Film className="w-4 h-4" /> Khám phá phim đang chiếu
        </Link>
      </div>
    );
  }

  const hours = Math.floor((recap.totalMinutesWatched || 0) / 60);
  const mins = (recap.totalMinutesWatched || 0) % 60;

  const chapters = [
    {
      tag: 'Chương 01 • Dấu ấn màn ảnh',
      title: `${recap.totalMovies} bộ phim, ${recap.totalTickets} tấm vé`,
      subtitle: `Bạn đã dành ${hours > 0 ? `${hours} giờ ` : ''}${mins} phút đắm chìm trong không gian điện ảnh tại UTE Cinema.`,
      statValue: `${recap.totalScreenings} suất chiếu`,
      statLabel: `Tổng chi tiêu: ${formatCurrency(recap.totalSpent)}`,
      accent: 'from-[#D71932]/25 via-[#14141A] to-[#101014]',
    },
    {
      tag: 'Chương 02 • Gu điện ảnh riêng',
      title: recap.topGenre ? `Thể loại yêu thích: ${recap.topGenre}` : 'Đa dạng thể loại',
      subtitle: recap.topTimeSlot
        ? `Khung giờ vàng của bạn là "${recap.topTimeSlot}"${recap.favoriteSeatRow ? ` tại vị trí quen thuộc ${recap.favoriteSeatRow}` : ''}.`
        : 'Mỗi lần ra rạp là một trải nghiệm mới mẻ.',
      statValue: recap.topTimeSlot || 'Linh hoạt',
      statLabel: recap.favoriteSeatRow ? `Vị trí quen thuộc: ${recap.favoriteSeatRow}` : 'Sẵn sàng mọi hàng ghế',
      accent: 'from-amber-500/20 via-[#14141A] to-[#101014]',
    },
    {
      tag: 'Chương 03 • Điểm hẹn quen thuộc',
      title: recap.topCinema || 'Hệ thống UTE Cinema',
      subtitle: 'Cụm rạp bạn ghé thăm nhiều nhất trong hành trình điện ảnh vừa qua.',
      statValue: recap.topCinema || 'UTE Cinema',
      statLabel: 'Cụm rạp gắn bó nhất',
      accent: 'from-sky-500/20 via-[#14141A] to-[#101014]',
    },
  ];

  const current = chapters[chapter];

  return (
    <div className="space-y-6">
      <div className={`relative overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br ${current.accent} p-6 sm:p-10 min-h-[280px] flex flex-col justify-between`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {chapters.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setChapter(i)}
                aria-label={`Chương ${i + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === chapter ? 'w-10 bg-[#D71932]' : 'w-4 bg-white/20 hover:bg-white/35'
                }`}
              />
            ))}
          </div>
          <span className="text-[11px] font-mono-code text-[#A1A1AA]">
            0{chapter + 1} / 0{chapters.length}
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={chapter}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, ease: CINEMA_EASE }}
            className="my-6 space-y-3"
          >
            <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#D71932]">
              {current.tag}
            </p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
              {current.title}
            </h3>
            <p className="text-sm text-[#A1A1AA] max-w-2xl leading-relaxed">{current.subtitle}</p>
            <div className="pt-3 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/8 border border-white/12 text-xs font-semibold text-[#F5F3EF]">
                <Ticket className="w-3.5 h-3.5 text-[#D71932]" /> {current.statValue}
              </span>
              <span className="text-xs text-[#A1A1AA]">{current.statLabel}</span>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between pt-4 border-t border-white/10">
          <button
            type="button"
            disabled={chapter === 0}
            onClick={() => setChapter((c) => Math.max(0, c - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F5F3EF] disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Trước
          </button>
          <button
            type="button"
            disabled={chapter === chapters.length - 1}
            onClick={() => setChapter((c) => Math.min(chapters.length - 1, c + 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#F5F3EF] disabled:opacity-30 cursor-pointer"
          >
            Tiếp <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {recap.highlights && recap.highlights.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" /> Những suất chiếu tiêu biểu
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {recap.highlights.map((h, i) => (
              <div
                key={`${h.bookingCode}-${i}`}
                className="rounded-xl bg-[#101014] border border-white/10 overflow-hidden p-2.5 flex flex-col gap-2"
              >
                <div className="aspect-[2/3] rounded-lg overflow-hidden bg-[#17171C]">
                  {h.moviePoster && (
                    <img
                      src={h.moviePoster}
                      alt={h.movieTitle}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <p className="text-xs font-semibold text-[#F5F3EF] truncate">{h.movieTitle}</p>
                <p className="text-[11px] text-[#71717A] truncate flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" /> {h.cinemaName}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
