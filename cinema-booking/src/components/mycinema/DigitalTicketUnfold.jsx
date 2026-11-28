import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Clock, MapPin, Popcorn, Ticket, X } from 'lucide-react';
import TicketCodes from '../booking/TicketCodes';
import { CINEMA_EASE } from '../common/CinemaMotion';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function DigitalTicketUnfold({ booking, onClose }) {
  return (
    <AnimatePresence>
      {booking && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scaleY: 0.65, y: 24, rotateX: -12 }}
            animate={{ opacity: 1, scaleY: 1, y: 0, rotateX: 0 }}
            exit={{ opacity: 0, scaleY: 0.72, y: 16 }}
            transition={{ duration: 0.45, ease: CINEMA_EASE }}
            onClick={(e) => e.stopPropagation()}
            style={{ transformOrigin: 'top center', perspective: 1200 }}
            className="relative w-full max-w-2xl rounded-2xl bg-[#101014] border border-white/15 shadow-2xl overflow-hidden text-[#F5F3EF] my-8"
          >
            {/* Header Strip */}
            <div className="relative px-6 py-5 bg-gradient-to-r from-[#1A0D12] via-[#13131A] to-[#101014] border-b border-dashed border-white/15 flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {booking.moviePoster && (
                  <img
                    src={booking.moviePoster}
                    alt={booking.movieTitle}
                    className="w-14 h-20 rounded-lg object-cover border border-white/15 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#D71932]">
                      Vé điện tử
                    </span>
                    <span className="text-[11px] font-mono-code px-2 py-0.5 rounded bg-white/8 text-[#A1A1AA]">
                      {booking.bookingCode}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#F5F3EF] truncate mt-1">
                    {booking.movieTitle}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A1A1AA] mt-1.5">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#D71932]" />
                      {booking.cinemaName} {booking.hallName ? `• ${booking.hallName}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      {formatDateTime(booking.showtimeStart)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng vé"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#A1A1AA] hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ticket Details Body */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#71717A]">Ghế ngồi</p>
                  <p className="font-mono-code font-semibold text-[#F5F3EF] mt-1">
                    {(booking.seatNumbers || []).join(', ') || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#71717A]">Trạng thái</p>
                  <p className="font-semibold text-[#F5F3EF] mt-1">{booking.status}</p>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#71717A]">Thanh toán</p>
                  <p className="font-semibold text-[#F5F3EF] mt-1">{booking.paymentMethod || 'PayPal'}</p>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#71717A]">Tổng tiền</p>
                  <p className="font-mono-code font-semibold text-amber-300 mt-1">
                    {formatCurrency(booking.finalAmount)}
                  </p>
                </div>
              </div>

              {booking.combos && booking.combos.length > 0 && (
                <div className="rounded-xl bg-white/[0.03] border border-white/8 p-4">
                  <p className="text-xs font-semibold text-[#F5F3EF] flex items-center gap-2 mb-2">
                    <Popcorn className="w-4 h-4 text-amber-400" /> Bắp nước & Combo kèm theo
                  </p>
                  <div className="space-y-1.5 text-xs text-[#A1A1AA]">
                    {booking.combos.map((c, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>
                          {c.name} × {c.quantity}
                        </span>
                        <span className="font-mono-code text-[#F5F3EF]">{formatCurrency(c.subtotal)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-[#F5F3EF] flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#D71932]" /> Mã QR Check-in tại quầy soát vé
                </p>
                <TicketCodes booking={booking} />
              </div>

              {booking.cinemaAddress && (
                <p className="text-[11px] text-[#71717A] flex items-center gap-1.5 pt-2 border-t border-white/8">
                  <Clock className="w-3.5 h-3.5" /> Địa chỉ rạp: {booking.cinemaAddress}
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
