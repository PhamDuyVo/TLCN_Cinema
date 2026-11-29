import { useCallback, useEffect, useState } from 'react';
import staffApi from '../../api/staffApi';
import StaffTicketPrintModal from './StaffTicketPrintModal';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';
import {
  Search,
  Printer,
  Mail,
  Banknote,
  Popcorn,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export default function StaffLookupPage() {
  const [query, setQuery] = useState('');
  const [bookings, setBookings] = useState([]);
  const [selected, setSelected] = useState(null);
  const [printBooking, setPrintBooking] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const runSearch = useCallback(async (searchText) => {
    setLoading(true);
    setError('');
    try {
      const list = dataOf(await staffApi.searchBookings((searchText ?? '').trim()));
      const safe = Array.isArray(list) ? list : [];
      setBookings(safe);
      setSelected((prev) => {
        if (prev && safe.some((b) => b.id === prev.id)) {
          return safe.find((b) => b.id === prev.id);
        }
        return safe[0] || null;
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runSearch('');
  }, [runSearch]);

  const updateSelectedInList = (updated) => {
    setSelected(updated);
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const handleConfirmCounterPayment = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = dataOf(
        await staffApi.confirmCounterPayment(selected.id, {
          paymentMethod,
          cashReceived: paymentMethod === 'CASH' ? selected.finalAmount : null,
        })
      );
      updateSelectedInList(updated);
      setNotice(`Đã thu tiền đơn ${updated.bookingCode} (${paymentMethod}).`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleDeliverCombos = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = dataOf(await staffApi.deliverCombos(selected.id));
      updateSelectedInList(updated);
      setNotice(`Đã xác nhận giao combo cho đơn ${updated.bookingCode}.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleResendEmail = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await staffApi.resendEmail(selected.id);
      setNotice(`Đã gửi lại vé điện tử cho đơn ${selected.bookingCode}.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status) => {
    const st = String(status || '').toUpperCase();
    if (st === 'PAID') return 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60';
    if (st === 'PENDING_PAYMENT' || st === 'PENDING') {
      return 'bg-amber-950/70 text-amber-300 border-amber-800/60';
    }
    return 'bg-red-950/70 text-red-300 border-red-800/60';
  };

  const hasUndeliveredCombos =
    selected?.combos?.length > 0 && selected.combos.some((c) => !c.deliveredAt);

  return (
    <div className="space-y-6 text-[#F5F3EF]">
      <div className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#F5F3EF] flex items-center gap-2">
            <Search className="w-5 h-5 text-[#D71932]" />
            Tra Cứu Vé &amp; Hỗ Trợ Khách Hàng
          </h1>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Tìm đơn đặt vé tại cụm rạp theo mã đơn, mã vé, số điện thoại hoặc email khách hàng
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập mã đơn (BK.../POS...), mã vé, SĐT hoặc email..."
            className="flex-1 bg-[#17171C] border border-white/12 rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] outline-none focus:border-[#D71932]"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold cursor-pointer"
          >
            Tìm kiếm
          </button>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-950/60 border border-red-800/70 rounded-xl p-4 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="bg-emerald-950/60 border border-emerald-800/70 rounded-xl p-4 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Bookings List */}
        <div className="lg:col-span-2 bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF]">
              Danh Sách Đơn Đặt Vé ({bookings.length})
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-[#A1A1AA] py-10 text-center">Đang tải danh sách đơn…</p>
          ) : !bookings.length ? (
            <p className="text-xs text-[#71717A] py-10 text-center">
              Không tìm thấy đơn đặt vé phù hợp.
            </p>
          ) : (
            <div className="space-y-2.5">
              {bookings.map((b) => {
                const isSelected = selected?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelected(b);
                      setNotice('');
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#D71932]/15 border-[#D71932]'
                        : 'bg-[#17171C] border-white/8 hover:border-white/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-code font-bold text-xs text-[#F5F3EF]">
                        {b.bookingCode}
                      </span>
                      <span
                        className={`text-[10px] font-mono-code font-semibold px-2 py-0.5 rounded border ${statusBadge(
                          b.status
                        )}`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#F5F3EF] mt-1">{b.movieTitle}</p>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-[#A1A1AA] mt-1">
                      <span>
                        {b.hallName} · {formatDateTime(b.startTime)}
                      </span>
                      <span className="font-mono-code font-semibold text-[#F5F3EF]">
                        {formatCurrency(b.finalAmount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#71717A] mt-1">
                      Khách: {b.customerName || 'Khách lẻ'} {b.customerPhone ? `· ${b.customerPhone}` : ''} · Ghế:{' '}
                      {(b.tickets || []).map((t) => t.seatNumber).join(', ')}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Booking Detail & Actions */}
        <aside className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-4 sticky top-20">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF] border-b border-white/8 pb-3">
            Chi Tiết &amp; Thao Tác
          </h2>

          {!selected ? (
            <p className="text-xs text-[#71717A] py-8 text-center">
              Chọn 1 đơn đặt vé ở danh sách bên trái để thao tác.
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="space-y-1">
                <p className="font-mono-code font-bold text-sm text-[#D71932]">
                  {selected.bookingCode}
                </p>
                <p className="font-semibold text-sm text-[#F5F3EF]">{selected.movieTitle}</p>
                <p className="text-[#A1A1AA]">
                  {selected.cinemaName} · {selected.hallName}
                </p>
                <p className="font-mono-code text-[#A1A1AA]">{formatDateTime(selected.startTime)}</p>
              </div>

              <div className="border-t border-white/8 pt-3 space-y-1">
                <p className="text-[#A1A1AA]">
                  Khách hàng: <strong className="text-[#F5F3EF]">{selected.customerName || 'Khách lẻ'}</strong>
                </p>
                {selected.customerPhone && (
                  <p className="text-[#A1A1AA]">SĐT: {selected.customerPhone}</p>
                )}
                {selected.customerEmail && (
                  <p className="text-[#A1A1AA] break-all">Email: {selected.customerEmail}</p>
                )}
              </div>

              <div className="border-t border-white/8 pt-3 space-y-1.5">
                <p className="font-semibold text-[#A1A1AA]">Ghế &amp; Trạng thái Check-in</p>
                {(selected.tickets || []).map((t) => (
                  <div key={t.id} className="flex justify-between font-mono-code">
                    <span>Ghế {t.seatNumber}</span>
                    <span className={t.status === 'USED' ? 'text-emerald-400' : 'text-[#A1A1AA]'}>
                      {t.status === 'USED' ? 'Đã soát' : t.status}
                    </span>
                  </div>
                ))}
              </div>

              {selected.combos?.length > 0 && (
                <div className="border-t border-white/8 pt-3 space-y-1.5">
                  <p className="font-semibold text-[#A1A1AA]">Combo bắp nước</p>
                  {selected.combos.map((c) => (
                    <div key={c.id} className="flex justify-between">
                      <span>
                        {c.quantity}× {c.comboName}
                      </span>
                      <span className={c.deliveredAt ? 'text-emerald-400' : 'text-amber-300'}>
                        {c.deliveredAt ? 'Đã giao' : 'Chờ giao'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-white/8 pt-3 flex justify-between items-baseline">
                <span className="text-[#A1A1AA]">Tổng tiền ({selected.paymentMethod || 'N/A'})</span>
                <span className="text-lg font-bold font-mono-code text-[#F5F3EF]">
                  {formatCurrency(selected.finalAmount)}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="border-t border-white/8 pt-3 space-y-2.5">
                {['PENDING_PAYMENT', 'PENDING'].includes(String(selected.status).toUpperCase()) && (
                  <div className="bg-[#17171C] border border-amber-500/30 rounded-xl p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-amber-300">
                      Đơn đang chờ thanh toán tại quầy
                    </p>
                    <select
                      aria-label="Phương thức thu tiền"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full bg-[#101014] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-[#F5F3EF]"
                    >
                      <option value="CASH">Tiền mặt (CASH)</option>
                      <option value="BANK_QR">Chuyển khoản QR (BANK_QR)</option>
                      <option value="CARD">Quẹt thẻ (CARD)</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmCounterPayment}
                      className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Banknote className="w-4 h-4" /> Xác nhận thu tiền
                    </button>
                  </div>
                )}

                {selected.status === 'PAID' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPrintBooking(selected)}
                      className="w-full py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" /> In lại vé
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendEmail}
                      className="w-full py-2.5 rounded-xl bg-[#17171C] hover:bg-white/10 border border-white/10 text-[#F5F3EF] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-4 h-4 text-sky-400" /> Gửi lại email vé
                    </button>

                    {hasUndeliveredCombos && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDeliverCombos}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Popcorn className="w-4 h-4" /> Xác nhận đã giao combo
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      <StaffTicketPrintModal booking={printBooking} onClose={() => setPrintBooking(null)} />
    </div>
  );
}
