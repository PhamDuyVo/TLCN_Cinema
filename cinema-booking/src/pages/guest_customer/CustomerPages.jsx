import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import bookingApi from '../../api/bookingApi';
import paymentApi from '../../api/paymentApi';
import TicketCodes from '../../components/booking/TicketCodes';
import { CinemaReveal } from '../../components/common/CinemaMotion';
import { CinemaErrorState, CinemaEmptyState } from '../../components/common/CinemaStates';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { RefreshCw, AlertCircle } from 'lucide-react';

export function TicketHistoryPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [cancellingCode, setCancellingCode] = useState(null);
  const [payingCode, setPayingCode] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    bookingApi
      .getMyBookings()
      .then(dataOf)
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Danh sách vé không hợp lệ.');
        if (active) setBookings(data);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  async function handlePayWithPayPal(booking) {
    if (payingCode) return;
    setPayingCode(booking.bookingCode);
    try {
      const createOrderFn = bookingApi.createPayPalOrder || paymentApi.createPayPalOrder;
      const res = dataOf(await createOrderFn(booking.bookingCode));
      if (res?.approveUrl) {
        window.location.href = res.approveUrl;
      } else {
        alert('Không thể tạo liên kết thanh toán PayPal.');
      }
    } catch (e) {
      alert('Lỗi thanh toán PayPal: ' + errorMessage(e));
    } finally {
      setPayingCode(null);
    }
  }

  async function handlePayWithVnPay(booking) {
    if (payingCode) return;
    setPayingCode(booking.bookingCode);
    try {
      const createVnPayFn = bookingApi.createVnPayUrl || paymentApi.createVnPayUrl;
      const res = dataOf(await createVnPayFn(booking.bookingCode));
      if (res?.paymentUrl) {
        window.location.href = res.paymentUrl;
      } else {
        alert('Không thể tạo liên kết thanh toán VNPay.');
      }
    } catch (e) {
      alert('Lỗi thanh toán VNPay: ' + errorMessage(e));
    } finally {
      setPayingCode(null);
    }
  }

  async function handleCancel(booking) {
    if (cancellingCode) return;
    const isPaid = booking.status === 'PAID';
    const isOnline = ['PAYPAL', 'VNPAY'].includes(booking.paymentMethod);
    const gatewayLabel = booking.paymentMethod === 'VNPAY' ? 'VNPay' : 'PayPal';

    const msg =
      isPaid && isOnline
        ? `Xác nhận hủy vé đơn ${booking.bookingCode}?\nKhoản tiền đã thanh toán sẽ được HOÀN TRẢ qua ${gatewayLabel}.`
        : `Xác nhận hủy đặt chỗ đơn ${booking.bookingCode}?`;

    if (!window.confirm(msg)) return;

    setCancellingCode(booking.bookingCode);
    setActionError('');
    setActionSuccess('');

    try {
      await bookingApi.cancelBooking(booking.bookingCode);
      setActionSuccess(
        isPaid && isOnline
          ? `Hủy vé & hoàn tiền ${gatewayLabel} thành công cho đơn ${booking.bookingCode}.`
          : `Hủy đơn ${booking.bookingCode} thành công.`
      );
      setRetry((v) => v + 1);
    } catch (e) {
      setActionError(`Hủy vé thất bại: ${errorMessage(e)}`);
    } finally {
      setCancellingCode(null);
    }
  }

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-24 text-[#F5F3EF]">
      <div className="flex flex-wrap justify-between items-end gap-4 mb-8 pb-5 border-b border-white/8">
        <div>
          <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mb-1">
            Lịch sử giao dịch
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">Vé của tôi</h1>
          <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
            Quản lý vé điện tử QR và trạng thái thanh toán các suất chiếu đã đặt
          </p>
        </div>
        <button
          type="button"
          className="px-4 py-2 rounded-xl bg-[#101014] border border-white/10 hover:border-white/20 text-[#F5F3EF] text-xs font-medium flex items-center gap-2 cursor-pointer transition"
          disabled={loading}
          onClick={() => setRetry((v) => v + 1)}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {actionSuccess && (
        <div role="status" className="bg-emerald-950/50 border border-emerald-800/70 text-emerald-300 p-3.5 rounded-xl text-xs mb-5">
          {actionSuccess}
        </div>
      )}

      {actionError && (
        <div role="alert" className="bg-red-950/50 border border-red-800/70 text-red-300 p-3.5 rounded-xl text-xs mb-5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-[#101014] border border-white/8" />
          ))}
        </div>
      ) : error ? (
        <CinemaErrorState message={error} onRetry={() => setRetry((v) => v + 1)} />
      ) : !bookings.length ? (
        <CinemaEmptyState
          title="Bạn chưa có đơn đặt vé nào"
          description="Hãy chọn bộ phim yêu thích và đặt chỗ trực tuyến ngay hôm nay."
          ctaLabel="Khám phá phim đang chiếu"
          ctaTo="/movies"
        />
      ) : (
        <div className="space-y-6">
          {bookings.map((booking) => {
            const status = booking.status?.toUpperCase() || '';
            const isCancelled = ['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(status);
            const isPaid = status === 'PAID';
            const isPending = status === 'PENDING_PAYMENT';

            return (
              <CinemaReveal key={booking.bookingCode}>
                <article className="bg-[#101014] border border-white/12 rounded-2xl overflow-hidden">
                  {/* Top Stub */}
                  <div className="p-6 flex flex-wrap justify-between items-start gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-code font-semibold text-xs text-[#D71932]">
                          {booking.bookingCode}
                        </span>
                        <span className="text-xs text-[#71717A]">·</span>
                        <span className="text-xs text-[#A1A1AA]">
                          {booking.paymentMethod === 'PAYPAL'
                            ? 'PayPal'
                            : booking.paymentMethod === 'VNPAY'
                            ? 'VNPay'
                            : 'Tại quầy'}
                        </span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-[#F5F3EF]">{booking.movieTitle}</h2>
                      <p className="text-xs text-[#A1A1AA]">
                        {booking.cinemaName} · {booking.hallName} ·{' '}
                        <span className="font-mono-code text-[#F5F3EF]">{formatDateTime(booking.showtimeStart)}</span>
                      </p>
                      <p className="text-xs text-[#A1A1AA] pt-1">
                        Ghế:{' '}
                        <strong className="text-[#F5F3EF] font-mono-code">
                          {booking.seatNumbers?.join(', ')}
                        </strong>
                      </p>
                    </div>

                    <div className="text-left sm:text-right space-y-2">
                      <span
                        className={`inline-block px-3 py-1 rounded-lg text-[11px] font-semibold ${
                          isPaid
                            ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/60'
                            : isPending
                            ? 'bg-amber-950/70 text-amber-300 border border-amber-800/60'
                            : 'bg-red-950/70 text-red-300 border border-red-800/60'
                        }`}
                      >
                        {isPaid
                          ? 'Đã thanh toán'
                          : isPending
                          ? 'Chờ thanh toán tại quầy'
                          : status === 'REFUNDED'
                          ? 'Đã hoàn tiền'
                          : 'Đã hủy'}
                      </span>
                      <p className="font-mono-code font-bold text-lg text-[#F5F3EF]">
                        {formatCurrency(booking.finalAmount)}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Stub with Ticket Perforation */}
                  <div className="px-6 py-4 bg-[#17171C]/60 ute-ticket-divider">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Link
                        className="text-[#F5F3EF] hover:text-[#D71932] underline font-medium text-xs transition"
                        to={`/booking-success?bookingCode=${encodeURIComponent(booking.bookingCode)}`}
                      >
                        Xem chi tiết vé điện tử
                      </Link>

                      <div className="flex flex-wrap items-center gap-2">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={payingCode === booking.bookingCode}
                              onClick={() => handlePayWithVnPay(booking)}
                              className="bg-[#005BAA] hover:bg-[#004a8c] text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40"
                            >
                              {payingCode === booking.bookingCode ? 'Đang kết nối…' : 'Thanh toán VNPay'}
                            </button>
                            <button
                              type="button"
                              disabled={payingCode === booking.bookingCode}
                              onClick={() => handlePayWithPayPal(booking)}
                              className="bg-[#0070BA] hover:bg-[#005ea6] text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40"
                            >
                              {payingCode === booking.bookingCode ? 'Đang kết nối…' : 'Thanh toán PayPal'}
                            </button>
                          </>
                        )}

                        {!isCancelled && (
                          <button
                            type="button"
                            disabled={cancellingCode === booking.bookingCode}
                            onClick={() => handleCancel(booking)}
                            className="text-red-400 hover:text-red-300 bg-red-950/30 border border-red-900/50 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-40"
                          >
                            {cancellingCode === booking.bookingCode
                              ? 'Đang hủy…'
                              : isPaid && ['PAYPAL', 'VNPAY'].includes(booking.paymentMethod)
                              ? 'Hủy vé & Hoàn tiền'
                              : 'Hủy đặt vé'}
                          </button>
                        )}
                      </div>
                    </div>

                    {isPaid && <TicketCodes booking={booking} />}
                  </div>
                </article>
              </CinemaReveal>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default TicketHistoryPage;
