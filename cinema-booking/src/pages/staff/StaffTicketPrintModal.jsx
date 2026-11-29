import { QRCodeSVG } from 'qrcode.react';
import { Printer, X } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function StaffTicketPrintModal({ booking, onClose }) {
  if (!booking) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div className="bg-[#101014] border border-white/10 rounded-2xl max-w-2xl w-full p-6 space-y-5 print:border-none print:bg-white print:text-black print:shadow-none">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 print:hidden">
          <div>
            <h2 className="text-base font-bold text-[#F5F3EF]">Phiếu Vé &amp; Hóa Đơn POS</h2>
            <p className="text-xs text-[#71717A] font-mono-code">
              Mã đơn: {booking.bookingCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In vé ngay
            </button>
            <button
              type="button"
              aria-label="Đóng phiếu in"
              onClick={onClose}
              className="p-2 rounded-xl bg-[#17171C] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Ticket Content */}
        <div className="bg-[#F5F3EF] text-[#09090B] rounded-xl p-5 space-y-4">
          <div className="border-b border-dashed border-zinc-400 pb-3 flex flex-wrap justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono-code uppercase tracking-widest text-zinc-600">
                {booking.cinemaName || 'UTE CINEMA'}
              </p>
              <h3 className="text-lg font-bold">{booking.movieTitle}</h3>
              <p className="text-xs text-zinc-700">
                {booking.hallName} {booking.screenType ? `(${booking.screenType})` : ''} ·{' '}
                {formatDateTime(booking.startTime)}
              </p>
            </div>
            <div className="text-right font-mono-code">
              <p className="text-[11px] text-zinc-600">MÃ ĐƠN</p>
              <p className="text-sm font-bold">{booking.bookingCode}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(booking.tickets || []).map((t) => (
              <div
                key={t.id || t.ticketCode}
                className="border border-zinc-300 rounded-xl p-3.5 flex flex-col items-center text-center bg-white"
              >
                <p className="font-mono-code font-bold text-sm">
                  Ghế {t.seatNumber}{' '}
                  <span className="text-xs font-normal text-zinc-600">({t.seatType})</span>
                </p>
                <p className="text-xs text-zinc-700 mb-2 font-mono-code">
                  {formatCurrency(t.price)}
                </p>
                {t.qrPayload ? (
                  <QRCodeSVG
                    value={t.qrPayload}
                    size={128}
                    marginSize={2}
                    title={`QR vé ghế ${t.seatNumber}`}
                  />
                ) : (
                  <p className="text-xs text-zinc-500 py-4">{t.status}</p>
                )}
                <p className="text-[10px] font-mono-code text-zinc-500 mt-2 break-all">
                  {t.ticketCode}
                </p>
              </div>
            ))}
          </div>

          {booking.combos?.length > 0 && (
            <div className="border-t border-dashed border-zinc-400 pt-3 text-xs space-y-1">
              <p className="font-bold uppercase text-[11px] text-zinc-700">Combo bắp nước</p>
              {booking.combos.map((c) => (
                <div key={c.id || c.comboId} className="flex justify-between font-mono-code">
                  <span>
                    {c.quantity}× {c.comboName}
                  </span>
                  <span>{formatCurrency(c.subtotal)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-dashed border-zinc-400 pt-3 text-xs space-y-1 font-mono-code">
            {Number(booking.discountAmount) > 0 && (
              <div className="flex justify-between text-zinc-700">
                <span>Giảm giá ({booking.promotionCode || 'Voucher'})</span>
                <span>-{formatCurrency(booking.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm">
              <span>TỔNG THANH TOÁN ({booking.paymentMethod || 'CASH'})</span>
              <span>{formatCurrency(booking.finalAmount)}</span>
            </div>
            {booking.cashReceived != null && (
              <>
                <div className="flex justify-between text-zinc-700">
                  <span>Tiền khách đưa</span>
                  <span>{formatCurrency(booking.cashReceived)}</span>
                </div>
                <div className="flex justify-between text-zinc-700">
                  <span>Tiền thối lại</span>
                  <span>{formatCurrency(booking.changeAmount)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
