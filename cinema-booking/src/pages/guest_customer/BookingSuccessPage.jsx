import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import TicketCodes from '../../components/booking/TicketCodes';
import { DigitalTicketPrint } from '../../components/common/CinemaMotion';
import bookingApi from '../../api/bookingApi';
import paymentApi from '../../api/paymentApi';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function BookingSuccessPage() {
  const [params] = useSearchParams();
  const code = params.get('bookingCode');
  const paypalToken = params.get('token');
  const paymentStatus = params.get('paymentStatus');
  const paymentMessage = params.get('paymentMessage');
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    async function init() {
      setError('');
      try {
        if (paypalToken) {
          try {
            const captureFn = bookingApi.capturePayPalOrder || paymentApi.capturePayPalOrder;
            if (captureFn) await captureFn(paypalToken);
          } catch (captureErr) {
            console.warn('Capture order note:', captureErr);
          }
        }

        if (code) {
          const data = dataOf(await bookingApi.getBookingDetail(code));
          if (active) setBooking(data);
        }
      } catch (e) {
        if (active) {
          setBooking(null);
          setError(errorMessage(e));
        }
      }
    }

    if (code || paypalToken) {
      init();
    }

    return () => {
      active = false;
    };
  }, [code, paypalToken, retry]);

  const current = booking?.bookingCode === code ? booking : null;
  const status = current?.status?.toUpperCase() || '';
  const paid = ['PAID', 'CHECKED_IN'].includes(status);
  const reserved = status === 'PENDING_PAYMENT';
  const cancelled = ['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(status);

  async function handlePayWithPayPal() {
    if (!current?.bookingCode || paying) return;
    setPaying(true);
    try {
      const createOrderFn = bookingApi.createPayPalOrder || paymentApi.createPayPalOrder;
      const res = dataOf(await createOrderFn(current.bookingCode));
      if (res?.approveUrl) {
        window.location.href = res.approveUrl;
      } else {
        alert('Không thể tạo liên kết thanh toán PayPal. Vui lòng thử lại sau.');
      }
    } catch (e) {
      alert('Lỗi tạo thanh toán PayPal: ' + errorMessage(e));
    } finally {
      setPaying(false);
    }
  }

  async function handlePayWithVnPay() {
    if (!current?.bookingCode || paying) return;
    setPaying(true);
    try {
      const createVnPayFn = bookingApi.createVnPayUrl || paymentApi.createVnPayUrl;
      const res = dataOf(await createVnPayFn(current.bookingCode));
      if (res?.paymentUrl) {
        window.location.href = res.paymentUrl;
      } else {
        alert('Không thể tạo liên kết thanh toán VNPay. Vui lòng thử lại sau.');
      }
    } catch (e) {
      alert('Lỗi tạo thanh toán VNPay: ' + errorMessage(e));
    } finally {
      setPaying(false);
    }
  }

  async function handleCancelBooking() {
    if (!current?.bookingCode || cancelling) return;
    const isPaidOnline = paid && ['PAYPAL', 'VNPAY'].includes(current.paymentMethod);
    const gatewayLabel = current.paymentMethod === 'VNPAY' ? 'VNPay' : 'PayPal';
    const confirmMsg = isPaidOnline
      ? `Bạn có chắc chắn muốn hủy đơn vé ${current.bookingCode}?\nSố tiền sẽ được tự động HOÀN TRẢ qua ${gatewayLabel}.`
      : `Bạn có chắc chắn muốn hủy đơn đặt chỗ ${current.bookingCode}?`;

    if (!window.confirm(confirmMsg)) return;

    setCancelling(true);
    try {
      const updated = dataOf(await bookingApi.cancelBooking(current.bookingCode));
      setBooking(updated);
      alert(isPaidOnline ? `Hủy vé và hoàn tiền qua ${gatewayLabel} thành công!` : 'Đã hủy đơn đặt vé thành công!');
    } catch (e) {
      alert('Không thể hủy vé: ' + errorMessage(e));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <main className="bg-[#09090B] min-h-screen py-12 px-4 text-[#F5F3EF]">
      <div className="max-w-xl mx-auto">
        {!code ? (
          <div className="bg-[#101014] border border-white/10 rounded-2xl p-8">
            <p role="alert">Thiếu mã đặt vé. Vui lòng kiểm tra Vé của tôi.</p>
          </div>
        ) : error ? (
          <div className="bg-[#101014] border border-white/10 rounded-2xl p-8">
            <p role="alert" className="text-red-400">
              {error}{' '}
              <button onClick={() => setRetry((v) => v + 1)} className="underline font-semibold text-white cursor-pointer ml-2">
                Thử lại
              </button>
            </p>
          </div>
        ) : !current ? (
          <div className="bg-[#101014] border border-white/10 rounded-2xl p-8 text-center">
            <p role="status" className="text-[#A1A1AA] text-sm">Đang xác minh đặt vé…</p>
          </div>
        ) : (
          <div className="bg-[#101014] border border-white/12 rounded-2xl overflow-hidden shadow-2xl">
            {/* Top Ticket Header */}
            <div className="p-6 sm:p-8 bg-[#17171C]">
              <div className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mb-2">
                UTE Cinema · Xác nhận vé
              </div>
              <h1 className="text-2xl font-bold text-[#F5F3EF]">
                {reserved
                  ? 'ĐÃ XÁC NHẬN ĐẶT CHỖ'
                  : paid
                  ? 'ĐÃ THANH TOÁN'
                  : cancelled
                  ? 'ĐƠN ĐẶT VÉ ĐÃ HỦY'
                  : 'TRẠNG THÁI ĐẶT VÉ'}
              </h1>

              {reserved && paymentStatus && ['FAILED', 'INVALID_SIGNATURE'].includes(paymentStatus.toUpperCase()) && (
                <p role="alert" className="text-red-300 mt-2.5 text-xs bg-red-950/50 border border-red-800/70 p-2.5 rounded-lg">
                  {paymentMessage || 'Giao dịch thanh toán trực tuyến chưa hoàn tất. Bạn có thể thử thanh toán lại bên dưới.'}
                </p>
              )}
              {reserved && (
                <p className="text-amber-300 mt-2.5 text-sm font-medium">
                  Chưa thanh toán — vui lòng thanh toán trực tuyến hoặc tại quầy rạp.
                </p>
              )}
              {paid && (
                <p className="text-emerald-400 mt-2 text-xs font-medium">
                  Thanh toán thành công qua{' '}
                  {current.paymentMethod === 'PAYPAL'
                    ? 'PayPal Sandbox'
                    : current.paymentMethod === 'VNPAY'
                    ? 'VNPay Sandbox'
                    : current.paymentMethod}. Vé điện tử đã sẵn sàng.
                </p>
              )}
              {cancelled && (
                <p className="text-[#A1A1AA] mt-2 text-xs font-medium">
                  {current.paymentMethod === 'PAYPAL'
                    ? 'Khoản tiền đã được hoàn trả về tài khoản PayPal.'
                    : current.paymentMethod === 'VNPAY'
                    ? 'Khoản tiền đã được hoàn trả qua cổng VNPay.'
                    : 'Đơn đặt chỗ đã được giải phóng.'}
                </p>
              )}
            </div>

            {/* Ticket Body with Perforation Cutouts */}
            <div className="p-6 sm:p-8 ute-ticket-divider space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code font-bold text-[#D71932] text-lg tracking-wider">
                  {current.bookingCode}
                </span>
                <span className="text-xs font-mono-code text-[#71717A]">
                  {current.paymentMethod === 'PAYPAL'
                    ? 'PayPal'
                    : current.paymentMethod === 'VNPAY'
                    ? 'VNPay'
                    : 'Tại quầy'}
                </span>
              </div>

              <div>
                <h2 className="font-semibold text-lg text-[#F5F3EF]">{current.movieTitle}</h2>
                <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
                  {current.cinemaName} · {current.hallName}
                </p>
                <p className="text-xs sm:text-sm text-[#D71932] font-mono-code mt-1">
                  {formatDateTime(current.showtimeStart)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-white/8 text-xs sm:text-sm">
                <div>
                  <span className="block text-[#71717A] text-xs mb-0.5">Ghế</span>
                  <span className="font-mono-code font-semibold text-[#F5F3EF]">
                    {current.seatNumbers?.join(', ')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[#71717A] text-xs mb-0.5">
                    {reserved ? 'Cần thanh toán' : 'Tổng tiền'}
                  </span>
                  <span className="font-mono-code font-bold text-base text-[#D71932]">
                    {formatCurrency(current.finalAmount)}
                  </span>
                </div>
              </div>

              {reserved && current.expiresAt && (
                <p className="text-xs text-amber-400 font-mono-code">
                  Hạn thanh toán: {formatDateTime(current.expiresAt)}
                </p>
              )}

              {reserved && (
                <div className="mt-4 p-4 bg-[#17171C] border border-sky-800/60 rounded-xl text-center space-y-2.5">
                  <p className="text-xs text-sky-200">
                    Hoàn tất thanh toán trực tuyến ngay qua VNPay hoặc PayPal
                  </p>
                  <button
                    type="button"
                    disabled={paying}
                    onClick={handlePayWithVnPay}
                    className="w-full py-2.5 bg-[#005BAA] hover:bg-[#004a8c] text-white font-semibold rounded-lg text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-40"
                  >
                    {paying ? 'Đang kết nối VNPay…' : 'THANH TOÁN NGAY QUA VNPAY (SANDBOX)'}
                  </button>
                  <button
                    type="button"
                    disabled={paying}
                    onClick={handlePayWithPayPal}
                    className="w-full py-2.5 bg-[#0070BA] hover:bg-[#005ea6] text-white font-semibold rounded-lg text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-40"
                  >
                    {paying ? 'Đang kết nối PayPal…' : 'THANH TOÁN NGAY QUA PAYPAL (SANDBOX)'}
                  </button>
                </div>
              )}

              {/* Digital Ticket Print Reveal ONLY when paid */}
              {paid && (
                <DigitalTicketPrint className="pt-2">
                  <TicketCodes booking={current} />
                </DigitalTicketPrint>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => setRetry((v) => v + 1)}
                  className="text-[#A1A1AA] hover:text-[#F5F3EF] underline text-xs cursor-pointer"
                >
                  Cập nhật trạng thái
                </button>

                {!cancelled && (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancelBooking}
                    className="text-red-400 hover:text-red-300 bg-red-950/30 border border-red-900/60 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-40"
                  >
                    {cancelling
                      ? 'Đang hủy…'
                      : paid && current.paymentMethod === 'PAYPAL'
                      ? 'Hủy vé & Hoàn tiền PayPal'
                      : paid && current.paymentMethod === 'VNPAY'
                      ? 'Hủy vé & Hoàn tiền VNPay'
                      : 'Hủy đơn đặt vé'}
                  </button>
                )}
              </div>

              <div className="flex gap-3 pt-4">
                <Link
                  to="/my-tickets"
                  className="flex-1 text-center bg-[#17171C] hover:bg-[#1E1E25] border border-white/10 rounded-xl px-4 py-3 font-semibold text-xs text-[#F5F3EF] transition"
                >
                  VÉ CỦA TÔI
                </Link>
                <Link
                  to="/"
                  className="flex-1 text-center bg-[#D71932] hover:bg-[#E52840] text-white rounded-xl px-4 py-3 font-semibold text-xs transition"
                >
                  VỀ TRANG CHỦ
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
