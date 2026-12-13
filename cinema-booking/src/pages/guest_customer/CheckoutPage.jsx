import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import bookingApi from '../../api/bookingApi';
import paymentApi from '../../api/paymentApi';
import showtimeApi from '../../api/showtimeApi';
import useCountdown from '../../hooks/useCountdown';
import {
  comboItems,
  dataOf,
  errorMessage,
  evaluatePromotion,
  timedHold,
  safeUrl,
} from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { CreditCard, Store, ShieldCheck, Tag, Check, Wallet } from 'lucide-react';

export default function CheckoutPage() {
  const [params] = useSearchParams();
  const id = Number(params.get('showtimeId'));
  if (!Number.isSafeInteger(id) || id <= 0)
    return (
      <main className="min-h-screen p-10 text-[#F5F3EF] max-w-xl mx-auto text-center">
        <p className="text-base font-medium">Chưa có suất chiếu để thanh toán.</p>
        <Link to="/" className="text-[#D71932] hover:underline font-medium mt-3 inline-block text-sm">
          Chọn phim và ghế
        </Link>
      </main>
    );
  return <CheckoutSession key={id} showtimeId={id} />;
}

function CheckoutSession({ showtimeId }) {
  const navigate = useNavigate();
  const [context, setContext] = useState(null);
  const [combos, setCombos] = useState([]);
  const [combosLoaded, setCombosLoaded] = useState(false);
  const [promotions, setPromotions] = useState([]);
  const [quantities, setQuantities] = useState(() => {
    try {
      const saved = sessionStorage.getItem('selected_combos');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [promotionCode, setPromotionCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('PAYPAL');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [error, setError] = useState('');
  const [online, setOnline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retry, setRetry] = useState(0);
  const submittingRef = useRef(false);
  const bookingCompletedRef = useRef(false);
  const cancelledHoldRef = useRef(false);
  const validHoldRef = useRef(false);
  const { formattedTime, isExpired } = useCountdown(
    context?.hold.expiresAt,
    context?.hold.clockOffset
  );

  useEffect(() => {
    let active = true,
      running = false;
    async function refresh() {
      if (running || submittingRef.current) return;
      running = true;
      try {
        const [map, hold, products, promoList] = await Promise.all([
          showtimeApi.getShowtimeSeats(showtimeId).then(dataOf),
          showtimeApi.getHold(showtimeId).then(dataOf),
          bookingApi.getCombos({ showtimeId }).then(dataOf),
          bookingApi.getPromotions
            ? bookingApi.getPromotions().then(dataOf).catch(() => [])
            : Promise.resolve([]),
        ]);
        if (active) {
          setContext({ ...map, hold: timedHold(hold) });
          setCombos(Array.isArray(products) ? products.filter((c) => c.isAvailable !== false) : []);
          setCombosLoaded(true);
          if (Array.isArray(promoList)) setPromotions(promoList);
          setOnline(true);
          setError('');
        }
      } catch (e) {
        if (active) {
          setOnline(false);
          setError(errorMessage(e));
        }
      } finally {
        running = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 5000);
    const visible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [showtimeId, retry]);

  const seatIds = context?.hold.seatIds || [];
  const validHold = context?.hold.status === 'ACTIVE' && !isExpired && seatIds.length > 0;

  useEffect(() => {
    validHoldRef.current = validHold;
  }, [validHold]);

  const releaseHoldOnLeave = async () => {
    if (cancelledHoldRef.current || bookingCompletedRef.current || !validHoldRef.current) return;
    cancelledHoldRef.current = true;
    const cancelFn = showtimeApi.cancelHold || showtimeApi.deleteHold;
    if (typeof cancelFn === 'function') {
      try {
        await cancelFn(showtimeId);
      } catch {
        // best-effort release when leaving checkout
      }
    }
  };

  useEffect(() => {
    return () => {
      if (cancelledHoldRef.current || bookingCompletedRef.current || !validHoldRef.current) return;
      cancelledHoldRef.current = true;
      const cancelFn = showtimeApi.cancelHold || showtimeApi.deleteHold;
      if (typeof cancelFn === 'function') {
        Promise.resolve(cancelFn(showtimeId)).catch(() => {});
      }
    };
  }, [showtimeId]);

  const handleBackToSeatSelection = async () => {
    await releaseHoldOnLeave();
    navigate(`/booking/${showtimeId}`);
  };
  const payloadKey = JSON.stringify({
    showtimeId,
    seatIds,
    combos: comboItems(quantities),
    promotionCode: promotionCode.trim().toUpperCase(),
    paymentMethod,
  });

  useEffect(() => {
    if (!validHold || !online) return;
    let active = true;
    const timer = setTimeout(() => {
      (async () => {
        const request = JSON.parse(payloadKey);
        if (request.promotionCode) {
          const base = dataOf(await bookingApi.quote({ ...request, promotionCode: '' }));
          dataOf(
            await bookingApi.applyPromotion({
              code: request.promotionCode,
              orderAmount: base.totalAmount,
            })
          );
        }
        return dataOf(await bookingApi.quote(request));
      })()
        .then((data) => {
          if (active) {
            setQuote({ key: payloadKey, data });
            setQuoteError('');
          }
        })
        .catch((e) => {
          if (active) {
            setQuote(null);
            setQuoteError(errorMessage(e));
          }
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [payloadKey, validHold, online, retry]);

  const currentQuote = quote?.key === payloadKey ? quote.data : null;
  const estimatedUsd = currentQuote?.finalAmount
    ? (Number(currentQuote.finalAmount) / 25400).toFixed(2)
    : '0.00';

  const availableComboIds = new Set(
    (combos || []).filter((c) => c.isAvailable !== false).map((c) => Number(c.id))
  );
  const invalidComboIds = combosLoaded
    ? Object.entries(quantities)
        .filter(([, qty]) => Number(qty) > 0)
        .map(([id]) => Number(id))
        .filter((id) => !availableComboIds.has(id))
    : [];
  const hasInvalidCombo = invalidComboIds.length > 0;

  const removeInvalidCombos = () => {
    setQuantities((prev) => {
      const next = { ...prev };
      for (const id of invalidComboIds) {
        delete next[id];
        delete next[String(id)];
      }
      try {
        sessionStorage.setItem('selected_combos', JSON.stringify(next));
      } catch {}
      return next;
    });
    setQuoteError('');
    setError('');
  };

  async function submit() {
    if (hasInvalidCombo) {
      setError('Combo bạn chọn không hợp lệ, vui lòng chọn combo khác');
      return;
    }
    if (submittingRef.current || !validHold || !online || !currentQuote) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        ...JSON.parse(payloadKey),
        paymentMethod,
      };

      const booking = dataOf(await bookingApi.createBooking(payload));

      if (!booking?.bookingCode) {
        throw new Error(
          'Máy chủ chưa trả mã đặt vé. Vui lòng kiểm tra Vé của tôi trước khi thử lại.'
        );
      }

      try {
        sessionStorage.removeItem('selected_combos');
      } catch {}

      bookingCompletedRef.current = true;

      if (paymentMethod === 'PAYPAL') {
        let approveUrl = booking.paymentUrl;
        if (!approveUrl) {
          try {
            const createOrderFn = bookingApi.createPayPalOrder || paymentApi.createPayPalOrder;
            const payRes = dataOf(await createOrderFn(booking.bookingCode));
            approveUrl = payRes?.approveUrl;
          } catch (payErr) {
            console.error('Lỗi khi gọi createPayPalOrder fallback:', payErr);
          }
        }

        if (approveUrl) {
          window.location.href = approveUrl;
          return;
        }

        throw new Error('Chưa thể lấy liên kết thanh toán PayPal. Vui lòng kiểm tra lại kết nối hoặc tài khoản PayPal.');
      }

      if (paymentMethod === 'VNPAY') {
        let vnpUrl = booking.paymentUrl;
        if (!vnpUrl) {
          try {
            const createVnPayFn = bookingApi.createVnPayUrl || paymentApi.createVnPayUrl;
            const vnpRes = dataOf(await createVnPayFn(booking.bookingCode));
            vnpUrl = vnpRes?.paymentUrl;
          } catch (vnpErr) {
            console.error('Lỗi khi gọi createVnPayUrl fallback:', vnpErr);
          }
        }

        if (vnpUrl) {
          window.location.href = vnpUrl;
          return;
        }

        throw new Error('Chưa thể lấy liên kết thanh toán VNPay. Vui lòng kiểm tra cấu hình VNPAY_TMN_CODE và VNPAY_HASH_SECRET.');
      }

      navigate(
        `/booking-success?bookingCode=${encodeURIComponent(booking.bookingCode)}`,
        { replace: true }
      );
    } catch (e) {
      setError(errorMessage(e));
      setQuote(null);
      setOnline(false);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const show = context?.showtime;
  const seatSubtotal = (context?.seats || [])
    .filter((s) => seatIds.includes(s.id))
    .reduce((sum, s) => sum + (Number(s.finalPrice) || 0), 0);
  const comboSubtotal = combos.reduce(
    (sum, c) => sum + (Number(c.price) || 0) * (quantities[c.id] || 0),
    0
  );
  const currentOrderAmount =
    currentQuote?.totalAmount != null
      ? Number(currentQuote.totalAmount)
      : seatSubtotal + comboSubtotal;
  const evaluatedPromotions = promotions
    .map((promo) => ({
      promo,
      evalResult: evaluatePromotion(promo, currentOrderAmount),
    }))
    .sort((a, b) => Number(b.evalResult.eligible) - Number(a.evalResult.eligible));

  return (
    <main className="min-h-screen text-[#F5F3EF] py-8 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="mb-8 pb-5 border-b border-white/8">
          <div className="flex items-center gap-2 text-[11px] font-mono-code text-[#71717A] mb-2">
            <span>01. Chọn ghế &amp; Bắp nước</span>
            <span>/</span>
            <span className="text-[#D71932] font-semibold">02. Thanh toán</span>
            <span>/</span>
            <span>03. Vé điện tử</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
            Xác nhận đơn &amp; Thanh toán
          </h1>
          <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
            Kiểm tra lại combo bắp nước, áp dụng mã giảm giá và chọn phương thức thanh toán
          </p>
        </div>

        {error && (
          <p role="alert" className="text-red-300 mb-6 bg-red-950/60 border border-red-800/70 p-4 rounded-xl text-sm">
            {error}{' '}
            <button onClick={() => setRetry((v) => v + 1)} className="underline ml-2 font-semibold text-white cursor-pointer">
              Thử lại
            </button>
          </p>
        )}

        {!context ? (
          <p role="status" className="text-[#A1A1AA] py-16 text-center text-sm">
            Đang tải đơn đặt vé…
          </p>
        ) : !validHold ? (
          <div role="alert" className="bg-[#101014] border border-white/10 p-8 rounded-2xl text-center">
            <p className="text-[#A1A1AA] mb-3 text-sm">Không còn ghế được giữ trong phiên này.</p>
            <Link className="text-[#D71932] underline font-semibold text-sm" to={`/booking/${showtimeId}`}>
              Quay lại chọn ghế
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-6">
              {/* Combos */}
              <section className="bg-[#101014] border border-white/10 rounded-2xl p-6">
                <h2 className="font-semibold text-[#F5F3EF] mb-4 text-base">
                  Combo bắp nước
                </h2>
                {hasInvalidCombo && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 rounded-xl bg-red-950/70 border border-red-700/80 text-red-200 text-sm flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="font-medium">
                      Combo bạn chọn không hợp lệ, vui lòng chọn combo khác
                    </span>
                    <button
                      type="button"
                      onClick={removeInvalidCombos}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Bỏ combo không hợp lệ
                    </button>
                  </div>
                )}
                {!combos.length && <p className="text-[#71717A] text-xs">Chưa có combo khả dụng.</p>}
                <div className="space-y-3">
                  {combos.map((combo) => (
                    <div
                      key={combo.id}
                      className="bg-[#17171C] border border-white/8 rounded-xl p-4 flex justify-between items-center gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={safeUrl(combo.imageUrl) || '/images/concession-combo-banner.jpg'}
                          alt={combo.name}
                          className="w-16 h-16 object-cover rounded-lg border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm text-[#F5F3EF]">{combo.name}</h3>
                          <p className="text-xs text-[#71717A] mt-0.5 line-clamp-1">{combo.description}</p>
                          <p className="text-[#F5F3EF] font-mono-code font-semibold text-sm mt-1">
                            {formatCurrency(combo.price)}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 items-center bg-[#101014] p-1 rounded-lg border border-white/8 shrink-0">
                        <button
                          type="button"
                          disabled={submitting || !(quantities[combo.id] > 0)}
                          aria-label={`Giảm ${combo.name}`}
                          onClick={() =>
                            setQuantities((q) => ({
                              ...q,
                              [combo.id]: Math.max(0, (q[combo.id] || 0) - 1),
                            }))
                          }
                          className="bg-[#17171C] hover:bg-white/10 rounded w-7 h-7 flex items-center justify-center font-semibold text-[#F5F3EF] disabled:opacity-30 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-5 text-center font-mono-code font-semibold text-[#F5F3EF] text-xs">
                          {quantities[combo.id] || 0}
                        </span>
                        <button
                          type="button"
                          disabled={submitting || quantities[combo.id] >= 99}
                          aria-label={`Thêm ${combo.name}`}
                          onClick={() =>
                            setQuantities((q) => ({
                              ...q,
                              [combo.id]: (q[combo.id] || 0) + 1,
                            }))
                          }
                          className="bg-[#D71932] hover:bg-[#E52840] rounded w-7 h-7 flex items-center justify-center font-semibold text-white disabled:opacity-30 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Voucher */}
              <section className="bg-[#101014] border border-white/10 rounded-2xl p-6">
                <label className="font-semibold block mb-3 text-sm text-[#F5F3EF]" htmlFor="promotion">
                  MÃ GIẢM GIÁ / VOUCHER
                </label>
                <input
                  id="promotion"
                  value={promotionCode}
                  disabled={submitting}
                  onChange={(e) => {
                    setPromotionCode(e.target.value);
                    setQuoteError('');
                  }}
                  placeholder="Nhập mã ưu đãi (ví dụ: GIAM30K)"
                  className="bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl p-3 w-full uppercase text-sm text-[#F5F3EF] outline-none font-mono-code font-semibold"
                />
                <p className="text-xs text-[#71717A] mt-2">
                  Mã ưu đãi và tổng tiền được máy chủ kiểm tra tự động.
                </p>

                {evaluatedPromotions.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-white/8">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-[#F5F3EF] flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#D71932]" />
                        Ưu đãi hiện có
                      </span>
                      <span className="text-[11px] text-[#71717A]">
                        Chọn 1 ưu đãi khả dụng cho hóa đơn
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {evaluatedPromotions.map(({ promo, evalResult }) => {
                        const isSelected =
                          promotionCode.trim().toUpperCase() === promo.code.toUpperCase();
                        const isPercent =
                          String(promo.discountType || '').toLowerCase() === 'percent';
                        const discountLabel = isPercent
                          ? `Giảm ${Number(promo.discountValue)}%`
                          : `Giảm ${formatCurrency(promo.discountValue)}`;
                        const minOrder = Number(promo.minOrderAmount) || 0;
                        const ineligibleText =
                          evalResult.missingAmount > 0
                            ? `Cần thêm ${formatCurrency(evalResult.missingAmount)} để áp dụng`
                            : evalResult.reason;

                        return (
                          <button
                            key={promo.id ?? promo.code}
                            type="button"
                            disabled={submitting || !evalResult.eligible}
                            aria-pressed={isSelected}
                            data-eligible={evalResult.eligible ? 'true' : 'false'}
                            onClick={() => {
                              if (!evalResult.eligible) return;
                              setPromotionCode(isSelected ? '' : promo.code);
                              setQuoteError('');
                            }}
                            className={`text-left rounded-xl p-3.5 border transition flex flex-col justify-between gap-2 ${
                              !evalResult.eligible
                                ? 'bg-[#09090B] border-white/5 text-[#71717A] opacity-45 grayscale cursor-not-allowed'
                                : isSelected
                                ? 'bg-[#D71932]/15 border-[#D71932] text-[#F5F3EF] cursor-pointer'
                                : 'bg-[#17171C] border-white/10 hover:border-[#D71932]/60 text-[#F5F3EF] cursor-pointer'
                            }`}
                          >
                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`font-mono-code text-xs font-bold tracking-wider px-2 py-0.5 rounded ${
                                    !evalResult.eligible
                                      ? 'bg-white/5 text-[#71717A]'
                                      : isSelected
                                      ? 'bg-[#D71932] text-white'
                                      : 'bg-white/10 text-[#F5F3EF]'
                                  }`}
                                >
                                  {promo.code}
                                </span>
                                {isSelected ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D71932]">
                                    <Check className="w-3.5 h-3.5" /> Đang áp dụng
                                  </span>
                                ) : evalResult.eligible ? (
                                  <span className="text-[11px] font-semibold text-emerald-400">
                                    -{formatCurrency(evalResult.estimatedDiscount)}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium text-[#71717A]">
                                    Không khả dụng
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-sm font-semibold mt-2 ${
                                  evalResult.eligible ? 'text-[#F5F3EF]' : 'text-[#71717A]'
                                }`}
                              >
                                {discountLabel}
                                {isPercent && promo.maxDiscountAmount != null
                                  ? ` (tối đa ${formatCurrency(promo.maxDiscountAmount)})`
                                  : ''}
                              </p>
                              {promo.description && (
                                <p className="text-[11px] text-[#A1A1AA] mt-0.5 line-clamp-2">
                                  {promo.description}
                                </p>
                              )}
                            </div>

                            <div className="pt-2 border-t border-white/8 text-[11px] w-full flex items-center justify-between gap-2">
                              {evalResult.eligible ? (
                                <span className="text-[#A1A1AA]">
                                  {minOrder > 0
                                    ? `Đơn từ ${formatCurrency(minOrder)}`
                                    : 'Áp dụng mọi hóa đơn'}
                                </span>
                              ) : (
                                <span className="text-amber-400/80">{ineligibleText}</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {quoteError && (
                  <p role="alert" className="text-red-300 mt-3 text-xs bg-red-950/50 p-3 rounded-lg border border-red-800/70">
                    {quoteError}{' '}
                    <button className="underline ml-2 font-semibold text-white cursor-pointer" onClick={() => setRetry((v) => v + 1)}>
                      Thử lại
                    </button>
                  </p>
                )}
              </section>

              {/* Payment Method */}
              <section className="bg-[#101014] border border-white/10 rounded-2xl p-6">
                <h2 className="font-semibold text-[#F5F3EF] mb-4 text-base">
                  Phương thức thanh toán
                </h2>
                <div className="space-y-3">
                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition ${
                      paymentMethod === 'PAYPAL'
                        ? 'bg-[#17171C] border-[#D71932]'
                        : 'bg-[#17171C]/50 border-white/8 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="PAYPAL"
                      checked={paymentMethod === 'PAYPAL'}
                      onChange={() => setPaymentMethod('PAYPAL')}
                      className="mt-1 accent-[#D71932]"
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CreditCard className="w-4 h-4 text-sky-400" />
                        <span className="font-semibold text-sm text-[#F5F3EF]">
                          Thanh toán trực tuyến PayPal
                        </span>
                        <span className="text-[10px] bg-sky-950 text-sky-300 border border-sky-800 px-2 py-0.5 rounded">
                          Sandbox
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">
                        Hỗ trợ tài khoản PayPal Sandbox, thẻ Visa, Mastercard, American Express.
                      </p>
                      {currentQuote && (
                        <p className="text-xs text-[#A1A1AA] mt-2 font-mono-code">
                          Quy đổi ước tính (1 USD ≈ 25.400 VND): <strong className="text-[#F5F3EF]">${estimatedUsd} USD</strong>
                        </p>
                      )}
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition ${
                      paymentMethod === 'VNPAY'
                        ? 'bg-[#17171C] border-[#D71932]'
                        : 'bg-[#17171C]/50 border-white/8 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="VNPAY"
                      checked={paymentMethod === 'VNPAY'}
                      onChange={() => setPaymentMethod('VNPAY')}
                      className="mt-1 accent-[#D71932]"
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Wallet className="w-4 h-4 text-blue-400" />
                        <span className="font-semibold text-sm text-[#F5F3EF]">
                          Thanh toán trực tuyến VNPay
                        </span>
                        <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800 px-2 py-0.5 rounded">
                          Sandbox · VND
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">
                        Thanh toán trực tiếp bằng VND qua thẻ ATM nội địa, VNPay-QR hoặc thẻ quốc tế.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition ${
                      paymentMethod === 'PAY_AT_COUNTER'
                        ? 'bg-[#17171C] border-[#D71932]'
                        : 'bg-[#17171C]/50 border-white/8 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="PAY_AT_COUNTER"
                      checked={paymentMethod === 'PAY_AT_COUNTER'}
                      onChange={() => setPaymentMethod('PAY_AT_COUNTER')}
                      className="mt-1 accent-[#D71932]"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-amber-400" />
                        <span className="font-semibold text-sm text-[#F5F3EF]">
                          Thanh toán tại quầy rạp
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">
                        Giữ chỗ trực tuyến và thanh toán tiền mặt hoặc thẻ tại quầy vé UTE Cinema trước giờ chiếu.
                      </p>
                    </div>
                  </label>
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs text-[#71717A]">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Bảo mật giao dịch SSL/TLS 256-bit</span>
                </div>
              </section>
            </div>

            {/* Sidebar Summary */}
            <aside className="bg-[#101014] border border-white/10 rounded-2xl p-6 h-fit sticky top-24">
              <h2 className="font-semibold mb-4 text-sm text-[#F5F3EF] border-b border-white/8 pb-3">
                Chi tiết đặt vé
              </h2>
              <p className="text-[#D71932] font-medium text-xs mb-4">
                Thời gian giữ ghế: <span className="font-mono-code font-bold text-sm">{formattedTime}</span>
              </p>
              <h3 className="font-semibold text-[#F5F3EF] text-base leading-snug">{show.movieTitle}</h3>
              <p className="text-xs text-[#A1A1AA] my-1">
                {show.cinemaName} · {show.hallName}
              </p>
              <p className="text-xs text-[#F5F3EF] font-mono-code">{formatDateTime(show.startTime)}</p>
              <p className="my-4 text-xs text-[#A1A1AA]">
                Ghế:{' '}
                <strong className="text-[#F5F3EF] font-mono-code">
                  {context.seats
                    .filter((s) => seatIds.includes(s.id))
                    .map((s) => s.seatNumber)
                    .join(', ')}
                </strong>
              </p>

              {currentQuote ? (
                <div className="border-y border-white/8 py-4 space-y-2 text-xs">
                  {[
                    ['Tiền vé', currentQuote.seatAmount],
                    ['Combo', currentQuote.comboAmount],
                    ['Giảm giá', currentQuote.discountAmount],
                  ].map(([label, value]) => (
                    <p key={label} className="flex justify-between text-[#A1A1AA]">
                      <span>{label}</span>
                      <span className="font-mono-code text-[#F5F3EF]">{formatCurrency(value)}</span>
                    </p>
                  ))}
                  <div className="pt-2 border-t border-white/8">
                    <p className="text-lg font-bold text-[#F5F3EF] flex justify-between items-baseline">
                      <span>Tổng tiền</span>
                      <span className="font-mono-code text-[#D71932]">
                        {formatCurrency(currentQuote.finalAmount)}
                      </span>
                    </p>
                    {paymentMethod === 'PAYPAL' && (
                      <p className="text-right text-xs text-[#71717A] mt-1 font-mono-code">
                        ≈ ${estimatedUsd} USD
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p role="status" className="text-[#71717A] my-4 text-xs">
                  {quoteError ? 'Chưa có báo giá hợp lệ.' : 'Đang xác nhận giá với máy chủ…'}
                </p>
              )}

              <button
                type="button"
                disabled={!currentQuote || submitting || !online || !validHold}
                onClick={submit}
                className="bg-[#D71932] hover:bg-[#E52840] disabled:bg-[#17171C] disabled:text-[#71717A] text-white font-semibold rounded-xl w-full py-3.5 mt-6 text-xs uppercase tracking-wider transition active:scale-[0.98] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting
                  ? 'ĐANG XỬ LÝ…'
                  : paymentMethod === 'PAYPAL'
                  ? `THANH TOÁN PAYPAL ($${estimatedUsd})`
                  : paymentMethod === 'VNPAY'
                  ? `THANH TOÁN VNPAY (${currentQuote ? formatCurrency(currentQuote.finalAmount) : ''})`
                  : 'XÁC NHẬN ĐẶT VÉ'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleBackToSeatSelection}
                className="block w-full text-center text-xs text-[#71717A] hover:text-[#F5F3EF] mt-4 transition cursor-pointer disabled:opacity-40"
              >
                Quay lại chọn ghế
              </button>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
