import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import staffApi from '../../api/staffApi';
import showtimeApi from '../../api/showtimeApi';
import bookingApi from '../../api/bookingApi';
import StaffTicketPrintModal from './StaffTicketPrintModal';
import {
  dataOf,
  errorMessage,
  evaluatePromotion,
  validateNoSingleSeatGap,
  vietnamDate,
} from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';
import {
  Ticket,
  Search,
  RefreshCw,
  Popcorn,
  UserCheck,
  Tag,
  Banknote,
  QrCode,
  CreditCard,
  Printer,
  AlertCircle,
  Check,
} from 'lucide-react';

export default function StaffPosPage() {
  const outlet = useOutletContext() || {};
  const staffProfile = outlet.staffProfile;
  const isCinemaLocked = Boolean(
    outlet.isCinemaLocked ??
      (staffProfile?.cinemaStatus && staffProfile.cinemaStatus.toLowerCase() !== 'active')
  );

  const [date, setDate] = useState(() => vietnamDate());
  const [movieQuery, setMovieQuery] = useState('');
  const [showtimes, setShowtimes] = useState([]);
  const [loadingShowtimes, setLoadingShowtimes] = useState(true);
  const [selectedShowtime, setSelectedShowtime] = useState(null);

  const [seatMap, setSeatMap] = useState(null);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);

  const [combos, setCombos] = useState([]);
  const [comboQuantities, setComboQuantities] = useState({});
  const [promotions, setPromotions] = useState([]);
  const [promotionCode, setPromotionCode] = useState('');

  const [memberQuery, setMemberQuery] = useState('');
  const [memberLookupBusy, setMemberLookupBusy] = useState(false);
  const [memberCustomer, setMemberCustomer] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [cashReceivedInput, setCashReceivedInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successBooking, setSuccessBooking] = useState(null);

  const loadShowtimes = useCallback(async () => {
    setLoadingShowtimes(true);
    setError('');
    try {
      const list = dataOf(
        await staffApi.getShowtimes({
          date,
          ...(movieQuery.trim() ? { q: movieQuery.trim() } : {}),
        })
      );
      const safeList = Array.isArray(list) ? list : [];
      setShowtimes(safeList);
      setSelectedShowtime((prev) => {
        if (prev && safeList.some((s) => s.id === prev.id)) {
          return safeList.find((s) => s.id === prev.id);
        }
        return safeList[0] || null;
      });
    } catch (e) {
      setError(errorMessage(e));
      setShowtimes([]);
    } finally {
      setLoadingShowtimes(false);
    }
  }, [date, movieQuery]);

  useEffect(() => {
    loadShowtimes();
  }, [loadShowtimes]);

  const [togglingComboId, setTogglingComboId] = useState(null);

  const handleToggleComboStock = async (combo) => {
    setTogglingComboId(combo.id);
    setError('');
    try {
      const next = !combo.isAvailable;
      await staffApi.toggleComboAvailability(combo.id, next);
      setCombos((prev) => prev.map((c) => (c.id === combo.id ? { ...c, isAvailable: next } : c)));
      if (!next) {
        setComboQuantities((q) => ({ ...q, [combo.id]: 0 }));
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setTogglingComboId(null);
    }
  };

  useEffect(() => {
    staffApi
      .getCombos()
      .then(dataOf)
      .then((list) => {
        if (Array.isArray(list)) setCombos(list);
      })
      .catch(() => {
        bookingApi
          .getCombos()
          .then(dataOf)
          .then((list) => {
            if (Array.isArray(list)) setCombos(list);
          })
          .catch(() => {});
      });

    if (bookingApi.getPromotions) {
      bookingApi
        .getPromotions()
        .then(dataOf)
        .then((list) => {
          if (Array.isArray(list)) setPromotions(list);
        })
        .catch(() => {});
    }
  }, []);

  const selectedShowtimeId = selectedShowtime?.id;

  const refreshSeatMap = useCallback(async () => {
    if (!selectedShowtimeId) {
      setSeatMap(null);
      return;
    }
    setLoadingSeats(true);
    try {
      const data = dataOf(await showtimeApi.getShowtimeSeats(selectedShowtimeId));
      setSeatMap(data);
      const availSet = new Set(
        (data?.seats || []).filter((s) => s.status === 'AVAILABLE').map((s) => s.id)
      );
      setSelectedSeatIds((prev) => prev.filter((id) => availSet.has(id)));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingSeats(false);
    }
  }, [selectedShowtimeId]);

  useEffect(() => {
    setSelectedSeatIds([]);
    refreshSeatMap();
    if (!selectedShowtimeId) return undefined;
    const timer = setInterval(refreshSeatMap, 5000);
    return () => clearInterval(timer);
  }, [selectedShowtimeId, refreshSeatMap]);

  const toggleSeat = (seat) => {
    if (seat.status !== 'AVAILABLE' || submitting) return;
    setSelectedSeatIds((prev) =>
      prev.includes(seat.id) ? prev.filter((id) => id !== seat.id) : [...prev, seat.id]
    );
    setError('');
  };

  const handleLookupCustomer = async () => {
    if (!memberQuery.trim()) return;
    setMemberLookupBusy(true);
    setError('');
    try {
      const customer = dataOf(await staffApi.lookupCustomer(memberQuery.trim()));
      setMemberCustomer(customer);
      setCustomerName(customer.fullName || '');
      setCustomerPhone(customer.phone || '');
      setCustomerEmail(customer.email || '');
    } catch (e) {
      setMemberCustomer(null);
      setError(errorMessage(e));
    } finally {
      setMemberLookupBusy(false);
    }
  };

  const seatsList = seatMap?.seats || [];
  const rows = seatsList.reduce((acc, s) => {
    (acc[s.seatRow] ||= []).push(s);
    return acc;
  }, {});

  const chosenSeats = seatsList.filter((s) => selectedSeatIds.includes(s.id));
  const seatSubtotal = chosenSeats.reduce((sum, s) => sum + (Number(s.finalPrice) || 0), 0);

  const selectedCombos = combos
    .filter((c) => (comboQuantities[c.id] || 0) > 0)
    .map((c) => ({
      ...c,
      quantity: comboQuantities[c.id],
      total: Number(c.price || 0) * comboQuantities[c.id],
    }));
  const comboSubtotal = selectedCombos.reduce((sum, c) => sum + c.total, 0);
  const orderSubtotal = seatSubtotal + comboSubtotal;

  const evaluatedPromotions = promotions
    .map((promo) => ({ promo, evalResult: evaluatePromotion(promo, orderSubtotal) }))
    .sort((a, b) => Number(b.evalResult.eligible) - Number(a.evalResult.eligible));

  const matchedPromo = evaluatedPromotions.find(
    ({ promo }) => promo.code?.toUpperCase() === promotionCode.trim().toUpperCase()
  );
  const estimatedDiscount =
    matchedPromo && matchedPromo.evalResult.eligible
      ? matchedPromo.evalResult.estimatedDiscount
      : 0;
  const finalAmount = Math.max(0, orderSubtotal - estimatedDiscount);

  const cashReceivedNum =
    cashReceivedInput.trim() === '' ? null : Number(cashReceivedInput.replace(/[^\d]/g, ''));
  const cashInsufficient =
    paymentMethod === 'CASH' && cashReceivedNum != null && cashReceivedNum < finalAmount;
  const changeAmount =
    paymentMethod === 'CASH' && cashReceivedNum != null && cashReceivedNum >= finalAmount
      ? cashReceivedNum - finalAmount
      : 0;

  const gapCheck = validateNoSingleSeatGap(seatsList, selectedSeatIds, []);

  const handleConfirmPosBooking = async () => {
    if (!selectedShowtime || chosenSeats.length === 0 || submitting || cashInsufficient) return;
    if (isCinemaLocked) {
      setError('Admin đang khóa rạp, hãy đợi thông báo mới nhất.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        showtimeId: selectedShowtime.id,
        seatIds: selectedSeatIds,
        combos: selectedCombos.map((c) => ({ comboId: c.id, quantity: c.quantity })),
        promotionCode: promotionCode.trim().toUpperCase() || null,
        customerId: memberCustomer?.id || null,
        customerName: customerName.trim() || null,
        customerPhone: customerPhone.trim() || null,
        customerEmail: customerEmail.trim() || null,
        paymentMethod,
        cashReceived: paymentMethod === 'CASH' ? (cashReceivedNum ?? finalAmount) : null,
      };
      const created = dataOf(await staffApi.createPosBooking(payload));
      setSuccessBooking(created);
      setSelectedSeatIds([]);
      setComboQuantities({});
      setPromotionCode('');
      setCashReceivedInput('');
      await Promise.all([refreshSeatMap(), loadShowtimes()]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-[#F5F3EF]">
      {/* Page Header */}
      <div className="bg-[#101014] border border-white/10 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#F5F3EF] flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#D71932]" />
            POS Bán Vé Trực Tiếp Tại Quầy
          </h1>
          <p className="text-xs text-[#A1A1AA] mt-1">
            {staffProfile?.cinemaName
              ? `${staffProfile.cinemaName} · Đồng bộ sơ đồ ghế thời gian thực`
              : 'Chọn suất chiếu, ghế ngồi và thu tiền trực tiếp tại quầy'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            loadShowtimes();
            refreshSeatMap();
          }}
          className="px-3.5 py-2 rounded-xl bg-[#17171C] hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F5F3EF] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới dữ liệu
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-950/60 border border-red-800/70 rounded-xl p-4 text-xs sm:text-sm text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div
        className={`grid grid-cols-1 lg:grid-cols-3 gap-6 items-start ${
          isCinemaLocked ? 'pointer-events-none opacity-50 select-none' : ''
        }`}
        aria-disabled={isCinemaLocked ? 'true' : undefined}
      >
        {/* Left 2 Columns: Showtimes + Seat Map + Combos */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Showtime picker */}
          <section className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF]">
                1. Chọn Phim &amp; Suất Chiếu
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Ngày chiếu POS"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-[#17171C] border border-white/12 rounded-xl px-3 py-1.5 text-xs text-[#F5F3EF] font-mono-code outline-none focus:border-[#D71932]"
                />
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={movieQuery}
                    onChange={(e) => setMovieQuery(e.target.value)}
                    placeholder="Tìm tên phim..."
                    className="bg-[#17171C] border border-white/12 rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#F5F3EF] outline-none focus:border-[#D71932]"
                  />
                </div>
              </div>
            </div>

            {loadingShowtimes ? (
              <p className="text-xs text-[#A1A1AA] py-6 text-center">Đang tải lịch chiếu của rạp…</p>
            ) : !showtimes.length ? (
              <p className="text-xs text-[#71717A] py-6 text-center">
                Không có suất chiếu khả dụng trong ngày {date}.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {showtimes.map((st) => {
                  const active = selectedShowtime?.id === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedShowtime(st)}
                      className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                        active
                          ? 'bg-[#D71932]/15 border-[#D71932]'
                          : 'bg-[#17171C] border-white/8 hover:border-white/25'
                      }`}
                    >
                      <span className="font-semibold text-sm text-[#F5F3EF] line-clamp-1 block">
                        {st.movieTitle}
                      </span>
                      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mt-1 font-mono-code">
                        <span>{formatDateTime(st.startTime).split(',')[0] || st.startTime?.slice(11, 16)}</span>
                        <span>
                          {st.hallName} · {st.screenType}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-[#71717A] font-mono-code">
                          {formatCurrency(st.basePrice)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono-code font-semibold ${
                            st.availableSeats > 0
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                              : 'bg-red-950/70 text-red-300 border border-red-800/50'
                          }`}
                        >
                          Còn {st.availableSeats}/{st.totalSeats}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Realtime Seat Map */}
          <section className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF]">
                2. Sơ Đồ Ghế POS (Realtime)
              </h2>
              {selectedShowtime && (
                <span className="text-xs text-[#A1A1AA] font-mono-code">
                  {selectedShowtime.hallName} · {selectedSeatIds.length} ghế chọn
                </span>
              )}
            </div>

            {!selectedShowtime ? (
              <p className="text-xs text-[#71717A] py-10 text-center">
                Vui lòng chọn 1 suất chiếu để hiển thị sơ đồ ghế.
              </p>
            ) : loadingSeats && !seatMap ? (
              <p className="text-xs text-[#A1A1AA] py-10 text-center">Đang tải sơ đồ ghế…</p>
            ) : (
              <div className="bg-[#09090B] border border-white/8 rounded-xl p-4 overflow-x-auto">
                <div className="min-w-max">
                  <div className="text-center mb-8">
                    <div className="w-2/3 mx-auto h-1.5 bg-gradient-to-r from-transparent via-[#F5F3EF]/60 to-transparent rounded-full" />
                    <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mt-2 inline-block">
                      Màn hình chiếu
                    </span>
                  </div>

                  <div className="space-y-2">
                    {Object.entries(rows)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([row, seats]) => (
                        <div key={row} className="flex items-center justify-center gap-2">
                          <span className="w-5 text-center text-xs font-mono-code text-[#71717A]">
                            {row}
                          </span>
                          <div
                            className="grid gap-1.5"
                            style={{
                              gridTemplateColumns: `repeat(${Math.max(
                                1,
                                ...seatsList.map((s) => s.layoutCol ?? s.seatCol)
                              )}, 2rem)`,
                            }}
                          >
                            {seats.map((seat) => {
                              const isSelected = selectedSeatIds.includes(seat.id);
                              const available = seat.status === 'AVAILABLE';
                              const isVip = seat.seatType?.toUpperCase() === 'VIP';
                              const isCouple = seat.seatType?.toUpperCase() === 'COUPLE';
                              return (
                                <button
                                  key={seat.id}
                                  type="button"
                                  style={{ gridColumn: seat.layoutCol ?? seat.seatCol }}
                                  disabled={!available || submitting}
                                  aria-label={`Ghế POS ${seat.seatNumber}`}
                                  aria-pressed={isSelected}
                                  onClick={() => toggleSeat(seat)}
                                  title={`${seat.seatNumber} · ${seat.seatType} · ${formatCurrency(
                                    seat.finalPrice
                                  )} · ${seat.status}`}
                                  className={`h-8 rounded-lg border text-xs font-mono-code font-semibold transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed ${
                                    isSelected
                                      ? 'bg-[#D71932] border-[#D71932] text-white'
                                      : !available
                                      ? 'bg-[#09090B] border-white/5 text-zinc-700'
                                      : isVip
                                      ? 'bg-[#1E1914] border-amber-500/40 text-amber-200 hover:border-amber-400'
                                      : isCouple
                                      ? 'bg-[#1D151B] border-rose-400/40 text-rose-200 hover:border-rose-300'
                                      : 'bg-[#17171C] border-white/12 text-[#F5F3EF] hover:border-white/40'
                                  }`}
                                >
                                  {seat.seatCol}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>

                  {selectedSeatIds.length > 0 && !gapCheck.valid && (
                    <p className="mt-4 text-xs text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded-xl px-3.5 py-2 text-center">
                      Lưu ý: đang chừa 1 ghế trống cạnh ghế đã chọn.
                    </p>
                  )}

                  <div className="mt-6 pt-3 border-t border-white/8 flex flex-wrap justify-center gap-4 text-[11px] text-[#A1A1AA]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-[#D71932]" /> Đang chọn
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-[#17171C] border border-white/15" /> Thường
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-[#1E1914] border border-amber-500/40" /> VIP
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-[#1D151B] border border-rose-400/40" /> Đôi
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-[#09090B] border border-white/10 opacity-40" /> Đã bán / Giữ
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 3. Combos */}
          <section className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF] flex items-center gap-2">
              <Popcorn className="w-4 h-4 text-[#D71932]" /> 3. Bán Kèm Combo Bắp Nước
            </h2>
            {!combos.length ? (
              <p className="text-xs text-[#71717A]">Chưa có combo khả dụng.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {combos.map((combo) => {
                  const isAvailable = combo.isAvailable !== false;
                  return (
                  <div
                    key={combo.id}
                    className={`bg-[#17171C] border rounded-xl p-3 flex items-center justify-between gap-3 transition ${
                      isAvailable ? 'border-white/8' : 'border-amber-500/30 opacity-70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs sm:text-sm font-semibold text-[#F5F3EF] truncate">
                          {combo.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-xs font-mono-code text-[#A1A1AA]">
                          {formatCurrency(combo.price)}
                        </p>
                        <button
                          type="button"
                          disabled={togglingComboId === combo.id}
                          onClick={() => handleToggleComboStock(combo)}
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer transition ${
                            isAvailable
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-amber-500/20 hover:text-amber-300'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-emerald-500/20 hover:text-emerald-300'
                          }`}
                        >
                          {isAvailable ? 'Còn hàng · Tắt' : 'Hết hàng · Bật lại'}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 bg-[#101014] p-1 rounded-lg border border-white/8">
                      <button
                        type="button"
                        aria-label={`Giảm POS ${combo.name}`}
                        disabled={!isAvailable || !(comboQuantities[combo.id] > 0)}
                        onClick={() =>
                          setComboQuantities((q) => ({
                            ...q,
                            [combo.id]: Math.max(0, (q[combo.id] || 0) - 1),
                          }))
                        }
                        className="w-7 h-7 rounded bg-[#17171C] text-[#F5F3EF] disabled:opacity-30 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-xs font-mono-code font-semibold">
                        {comboQuantities[combo.id] || 0}
                      </span>
                      <button
                        type="button"
                        aria-label={`Thêm POS ${combo.name}`}
                        disabled={!isAvailable}
                        onClick={() =>
                          setComboQuantities((q) => ({
                            ...q,
                            [combo.id]: (q[combo.id] || 0) + 1,
                          }))
                        }
                        className="w-7 h-7 rounded bg-[#D71932] text-white disabled:opacity-30 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky POS Invoice */}
        <aside className="bg-[#101014] border border-white/10 rounded-2xl p-5 space-y-5 sticky top-20">
          <div className="border-b border-white/8 pb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F5F3EF] uppercase tracking-wider">
              Tổng Hóa Đơn POS
            </h2>
            <span className="text-[11px] font-mono-code text-[#71717A]">
              {chosenSeats.length} ghế
            </span>
          </div>

          {/* Member lookup */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#A1A1AA] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#D71932]" />
              Khách hàng / Thành viên (tùy chọn)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLookupCustomer();
                  }
                }}
                placeholder="SĐT / Email / UTE-CIN-..."
                className="flex-1 bg-[#17171C] border border-white/12 rounded-xl px-3 py-2 text-xs text-[#F5F3EF] outline-none focus:border-[#D71932]"
              />
              <button
                type="button"
                disabled={memberLookupBusy}
                onClick={handleLookupCustomer}
                className="px-3 py-2 rounded-xl bg-[#17171C] hover:bg-white/10 border border-white/10 text-xs font-semibold cursor-pointer"
              >
                Tìm
              </button>
            </div>
            {memberCustomer && (
              <p className="text-[11px] text-emerald-400 font-mono-code">
                Thành viên: {memberCustomer.fullName} ({memberCustomer.memberCode})
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Tên khách"
                className="bg-[#17171C] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-[#F5F3EF] outline-none"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="SĐT nhận vé"
                className="bg-[#17171C] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-[#F5F3EF] outline-none"
              />
            </div>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="Email gửi vé điện tử (tùy chọn)"
              className="w-full bg-[#17171C] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-[#F5F3EF] outline-none"
            />
          </div>

          {/* Selected seats & combos */}
          <div className="border-t border-white/8 pt-3 space-y-2 text-xs">
            <div className="flex justify-between text-[#A1A1AA]">
              <span>Ghế ({chosenSeats.map((s) => s.seatNumber).join(', ') || 'Chưa chọn'})</span>
              <span className="font-mono-code text-[#F5F3EF]">{formatCurrency(seatSubtotal)}</span>
            </div>
            <div className="flex justify-between text-[#A1A1AA]">
              <span>Combo ({selectedCombos.reduce((a, c) => a + c.quantity, 0)} món)</span>
              <span className="font-mono-code text-[#F5F3EF]">{formatCurrency(comboSubtotal)}</span>
            </div>
          </div>

          {/* Promotions */}
          <div className="border-t border-white/8 pt-3 space-y-2">
            <label
              htmlFor="pos-promo"
              className="text-xs font-semibold text-[#A1A1AA] flex items-center gap-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-[#D71932]" />
              Mã khuyến mãi
            </label>
            <input
              id="pos-promo"
              type="text"
              value={promotionCode}
              onChange={(e) => setPromotionCode(e.target.value)}
              placeholder="Nhập hoặc chọn ưu đãi bên dưới"
              className="w-full bg-[#17171C] border border-white/12 rounded-xl px-3 py-2 text-xs uppercase font-mono-code text-[#F5F3EF] outline-none focus:border-[#D71932]"
            />
            {evaluatedPromotions.length > 0 && (
              <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {evaluatedPromotions.map(({ promo, evalResult }) => {
                  const selected = promotionCode.trim().toUpperCase() === promo.code.toUpperCase();
                  return (
                    <button
                      key={promo.id ?? promo.code}
                      type="button"
                      disabled={!evalResult.eligible}
                      onClick={() => setPromotionCode(selected ? '' : promo.code)}
                      className={`text-left px-2.5 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition ${
                        !evalResult.eligible
                          ? 'bg-[#09090B] border-white/5 text-[#71717A] opacity-45 grayscale cursor-not-allowed'
                          : selected
                          ? 'bg-[#D71932]/15 border-[#D71932] text-[#F5F3EF] cursor-pointer'
                          : 'bg-[#17171C] border-white/10 hover:border-[#D71932]/60 text-[#F5F3EF] cursor-pointer'
                      }`}
                    >
                      <span className="font-mono-code font-bold">{promo.code}</span>
                      {selected ? (
                        <span className="text-[#D71932] flex items-center gap-1 font-semibold">
                          <Check className="w-3 h-3" /> Đang chọn
                        </span>
                      ) : evalResult.eligible ? (
                        <span className="text-emerald-400 font-mono-code">
                          -{formatCurrency(evalResult.estimatedDiscount)}
                        </span>
                      ) : (
                        <span className="text-amber-400/80 truncate">
                          {evalResult.missingAmount > 0
                            ? `Thiếu ${formatCurrency(evalResult.missingAmount)}`
                            : evalResult.reason}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payment method & cash drawer */}
          <div className="border-t border-white/8 pt-3 space-y-3">
            <span className="text-xs font-semibold text-[#A1A1AA] block">Hình thức thu tiền</span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'CASH', label: 'Tiền mặt', Icon: Banknote },
                { id: 'BANK_QR', label: 'QR Bank', Icon: QrCode },
                { id: 'CARD', label: 'Quẹt thẻ', Icon: CreditCard },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id)}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer transition ${
                    paymentMethod === id
                      ? 'bg-[#D71932] border-[#D71932] text-white'
                      : 'bg-[#17171C] border-white/10 text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {paymentMethod === 'CASH' && (
              <div className="bg-[#17171C] border border-white/8 rounded-xl p-3 space-y-2">
                <label htmlFor="cash-received" className="text-[11px] text-[#A1A1AA] block">
                  Tiền khách đưa (VND)
                </label>
                <input
                  id="cash-received"
                  type="number"
                  min={0}
                  step={1000}
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  placeholder={String(finalAmount)}
                  className="w-full bg-[#101014] border border-white/12 rounded-lg px-3 py-1.5 text-sm font-mono-code text-[#F5F3EF] outline-none focus:border-[#D71932]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[finalAmount, 100000, 200000, 500000].map((amt, idx) => (
                    <button
                      key={`${amt}-${idx}`}
                      type="button"
                      onClick={() => setCashReceivedInput(String(amt))}
                      className="px-2 py-0.5 rounded bg-[#101014] border border-white/10 text-[10px] font-mono-code text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      {idx === 0 ? 'Đủ tiền' : formatCurrency(amt)}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-white/8">
                  <span className="text-[#A1A1AA]">Tiền thối lại:</span>
                  <span
                    className={`font-mono-code font-bold ${
                      cashInsufficient ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {cashInsufficient ? 'Chưa đủ tiền' : formatCurrency(changeAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Totals & Submit */}
          <div className="border-t border-white/8 pt-3 space-y-3">
            {estimatedDiscount > 0 && (
              <div className="flex justify-between text-xs text-emerald-400">
                <span>Giảm giá</span>
                <span className="font-mono-code">-{formatCurrency(estimatedDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline">
              <span className="text-xs font-semibold text-[#A1A1AA]">Tổng tiền thu</span>
              <span className="text-2xl font-bold font-mono-code text-[#D71932]">
                {formatCurrency(finalAmount)}
              </span>
            </div>

            <button
              type="button"
              disabled={isCinemaLocked || !chosenSeats.length || submitting || cashInsufficient}
              onClick={handleConfirmPosBooking}
              className="w-full py-3.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] disabled:bg-[#17171C] disabled:text-[#71717A] text-white font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              {isCinemaLocked
                ? 'RẠP ĐANG BỊ KHÓA'
                : submitting
                ? 'ĐANG XUẤT VÉ…'
                : 'XÁC NHẬN THANH TOÁN & IN VÉ'}
            </button>
          </div>
        </aside>
      </div>

      <StaffTicketPrintModal booking={successBooking} onClose={() => setSuccessBooking(null)} />
    </div>
  );
}
