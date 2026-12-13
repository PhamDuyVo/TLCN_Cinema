import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import showtimeApi from '../../api/showtimeApi';
import bookingApi from '../../api/bookingApi';
import useCountdown from '../../hooks/useCountdown';
import { CinemaErrorState } from '../../components/common/CinemaStates';
import {
  canSelectSeat,
  dataOf,
  errorMessage,
  timedHold,
  safeUrl,
  validateNoSingleSeatGap,
} from '../../utils/booking';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { Popcorn, Clock, AlertCircle } from 'lucide-react';

const CinemaHall3D = lazy(() => import('../../components/booking/CinemaHall3D'));

function getComboImage(combo) {
  if (safeUrl(combo.imageUrl)) return safeUrl(combo.imageUrl);
  return '/images/concession-combo-banner.jpg';
}

export default function BookingSeatPage() {
  const { showtimeId } = useParams();
  return <BookingSession key={showtimeId} showtimeId={showtimeId} />;
}

function BookingSession({ showtimeId }) {
  const navigate = useNavigate();
  const [map, setMap] = useState(null);
  const [hold, setHold] = useState(null);
  const [selected, setSelected] = useState([]);
  const [combos, setCombos] = useState([]);
  const [quantities, setQuantities] = useState(() => {
    try {
      const saved = sessionStorage.getItem('selected_combos');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [view, setView] = useState('2D');
  const [error, setError] = useState('');
  const [expiredNotice, setExpiredNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(false);
  const operation = useRef(false);
  const alive = useRef(true);
  const hasEditedLocally = useRef(false);
  const { formattedTime, isExpired } = useCountdown(hold?.expiresAt, hold?.clockOffset);

  const refresh = useCallback(async () => {
    if (operation.current) return;
    operation.current = true;
    try {
      const [seats, current, comboList] = await Promise.all([
        showtimeApi.getShowtimeSeats(showtimeId).then(dataOf),
        showtimeApi.getHold(showtimeId).then(dataOf),
        bookingApi.getCombos({ showtimeId }).then(dataOf).catch(() => []),
      ]);

      if (!alive.current) return;
      setMap(seats);
      setHold(timedHold(current));
      if (current.status === 'ACTIVE' && current.seatIds?.length > 0 && !hasEditedLocally.current) {
        setSelected(current.seatIds);
      } else {
        const activeHoldSet = new Set(current.status === 'ACTIVE' ? current.seatIds || [] : []);
        const seatById = new Map((seats?.seats || []).map((s) => [s.id, s]));
        setSelected((prev) =>
          prev.filter((id) => {
            const seat = seatById.get(id);
            return seat && (seat.status === 'AVAILABLE' || activeHoldSet.has(id));
          })
        );
      }
      if (Array.isArray(comboList)) {
        const availableCombos = comboList.filter((c) => c.isAvailable !== false);
        setCombos(availableCombos);
        const availableIds = new Set(availableCombos.map((c) => String(c.id)));
        setQuantities((prev) => {
          let changed = false;
          const next = {};
          for (const [cid, qty] of Object.entries(prev)) {
            if (qty > 0 && !availableIds.has(String(cid))) {
              changed = true;
            } else {
              next[cid] = qty;
            }
          }
          return changed ? next : prev;
        });
      }
      setOnline(true);
      setError('');
    } catch (e) {
      if (alive.current) {
        setError(errorMessage(e));
        setOnline(false);
      }
    } finally {
      operation.current = false;
    }
  }, [showtimeId]);

  useEffect(() => {
    alive.current = true;
    Promise.resolve().then(refresh);
    const interval = setInterval(refresh, 5000);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      alive.current = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  async function save(ids, release = false) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError('');
    try {
      const releaseFn = showtimeApi.cancelHold || showtimeApi.deleteHold;
      const current = dataOf(
        await (release
          ? releaseFn(showtimeId)
          : showtimeApi.putHold(showtimeId, ids))
      );
      if (alive.current) {
        hasEditedLocally.current = false;
        setHold(timedHold(current));
        setSelected(current.seatIds || []);
        setOnline(true);
      }
    } catch (e) {
      if (alive.current) {
        setError(errorMessage(e));
        setOnline(false);
      }
    } finally {
      operation.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const expired = hold?.status === 'EXPIRED' || (hold?.status === 'ACTIVE' && isExpired);

  // Tự động giải phóng phiên giữ ghế hết hạn và mở khóa lại sơ đồ ghế ngay lập tức
  useEffect(() => {
    if (!expired) return;
    let cancelled = false;
    (async () => {
      try {
        const releaseFn = showtimeApi.cancelHold || showtimeApi.deleteHold;
        if (releaseFn) await releaseFn(showtimeId);
      } catch {
        // Bỏ qua nếu server đã tự dọn phiên hết hạn
      }
      if (!cancelled && alive.current) {
        hasEditedLocally.current = false;
        setHold((prev) => (prev ? { ...prev, status: 'NONE', seatIds: [], expiresAt: null } : null));
        setSelected([]);
        setExpiredNotice('Phiên giữ ghế trước đã hết hạn. Sơ đồ ghế đã được làm mới, bạn có thể chọn lại ngay.');
        refresh();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [expired, showtimeId, refresh]);

  const serverHeldIds = hold?.status === 'ACTIVE' && !isExpired ? hold.seatIds || [] : [];
  const serverActiveHold = serverHeldIds.length > 0;
  const own = selected;
  const selectableOwnIds = Array.from(new Set([...own, ...serverHeldIds]));
  const gapCheck = validateNoSingleSeatGap(map?.seats || [], own, serverHeldIds);

  function toggle(seat) {
    if (busy || !online || !canSelectSeat(seat, selectableOwnIds)) return;
    const next = own.includes(seat.id)
      ? own.filter((id) => id !== seat.id)
      : [...own, seat.id];
    if (next.length > 8) {
      setError('Mỗi lượt đặt tối đa 8 ghế.');
      return;
    }
    if (next.length === 0 && serverActiveHold) {
      save([], true);
      return;
    }
    hasEditedLocally.current = true;
    setError('');
    setExpiredNotice('');
    setSelected(next);
  }

  const handleContinue = async () => {
    if (!chosen.length || busy || !online) return;
    if (!gapCheck.valid) {
      setError(gapCheck.message);
      return;
    }
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError('');
    try {
      const startFn = showtimeApi.startHold || showtimeApi.putHold;
      const current = dataOf(await startFn(showtimeId, own));
      if (!alive.current) return;
      hasEditedLocally.current = false;
      setHold(timedHold(current));
      setSelected(current.seatIds || own);
      setOnline(true);
      try {
        sessionStorage.setItem('selected_combos', JSON.stringify(quantities));
      } catch {}
      navigate(`/checkout?showtimeId=${showtimeId}`);
    } catch (e) {
      if (alive.current) {
        setError(errorMessage(e));
      }
    } finally {
      operation.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const handleClearSeats = () => {
    if (serverActiveHold) {
      save([], true);
    } else {
      hasEditedLocally.current = true;
      setSelected([]);
      setError('');
    }
  };

  const show = map?.showtime;

  const rows = (map?.seats || []).reduce((acc, seat) => {
    (acc[seat.seatRow] ||= []).push(seat);
    return acc;
  }, {});

  const chosen = (map?.seats || []).filter((s) => own.includes(s.id));
  const totalSeatAmount = chosen.reduce((acc, s) => acc + (s.finalPrice || 0), 0);

  const selectedCombosList = combos
    .filter((c) => (quantities[c.id] || 0) > 0)
    .map((c) => ({
      ...c,
      quantity: quantities[c.id],
      total: c.price * quantities[c.id],
    }));

  const totalComboAmount = selectedCombosList.reduce((acc, c) => acc + c.total, 0);
  const grandTotal = totalSeatAmount + totalComboAmount;

  return (
    <div className="min-h-screen text-[#F5F3EF] py-8 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Stepper & Header */}
        <div className="flex flex-wrap justify-between items-end gap-4 mb-8 pb-5 border-b border-white/8">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono-code text-[#71717A] mb-2">
              <span className="text-[#D71932] font-semibold">01. Chọn ghế &amp; Bắp nước</span>
              <span>/</span>
              <span>02. Thanh toán</span>
              <span>/</span>
              <span>03. Vé điện tử</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
              {show?.movieTitle || 'Đang tải thông tin suất chiếu…'}
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              {show?.cinemaName} · {show?.hallName} · {formatDateTime(show?.startTime)}
            </p>
          </div>

          {serverActiveHold && own.length > 0 && !expired && (
            <div className="flex items-center gap-3 bg-[#101014] border border-[#D71932]/50 px-4 py-2.5 rounded-xl">
              <Clock className="w-4 h-4 text-[#D71932]" />
              <div className="text-right">
                <span className="text-[10px] text-[#71717A] block leading-none mb-1">
                  Thời gian giữ ghế
                </span>
                <span className="text-lg font-bold text-[#F5F3EF] font-mono-code leading-none">
                  {formattedTime}
                </span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="bg-red-950/60 border border-red-800/70 p-4 rounded-xl mb-6 text-sm flex items-center justify-between text-red-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" /> {error}
            </span>
            <button onClick={refresh} className="underline text-xs cursor-pointer font-semibold text-white">
              Tải lại trạng thái
            </button>
          </div>
        )}

        {expiredNotice && (
          <div
            role="status"
            className="bg-amber-950/60 border border-amber-700/70 p-4 rounded-xl mb-6 text-sm flex items-center justify-between text-amber-200"
          >
            <span>{expiredNotice}</span>
            <button
              type="button"
              onClick={() => setExpiredNotice('')}
              className="underline text-xs cursor-pointer font-semibold text-white ml-4 shrink-0"
            >
              Đã hiểu
            </button>
          </div>
        )}

        {!map ? (
          error ? (
            <CinemaErrorState message={error} onRetry={refresh} />
          ) : (
            <div className="py-24 text-center text-[#A1A1AA]">
              <div className="w-8 h-8 border-2 border-[#D71932] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm">Đang tải sơ đồ phòng chiếu…</p>
            </div>
          )
        ) : (
          <div className="grid lg:grid-cols-3 gap-8 items-start">
            {/* Left 2 Columns: Seat Map & Combos */}
            <div className="lg:col-span-2 space-y-8">
              {/* SECTION 1: SEAT MAP */}
              <section className="bg-[#101014] border border-white/10 rounded-2xl p-5 sm:p-6 overflow-hidden">
                <div className="flex justify-between items-center mb-6">
                  <div className="flex gap-1.5 bg-[#17171C] p-1 rounded-xl border border-white/8">
                    {['2D', '3D'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={view === mode}
                        onClick={() => setView(mode)}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          view === mode
                            ? 'bg-[#D71932] text-white'
                            : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-[#71717A] hidden sm:inline">
                    Tối đa 8 ghế mỗi lượt đặt
                  </span>
                </div>

                {view === '2D' ? (
                  <div className="overflow-x-auto">
                    <div className="min-w-max p-4">
                      {/* Curved Cinema Screen */}
                      <div className="relative mb-12 text-center">
                        <div className="w-3/4 mx-auto h-1.5 bg-gradient-to-r from-transparent via-[#F5F3EF]/60 to-transparent rounded-full" />
                        <span className="inline-block mt-2.5 text-[10px] font-mono-code uppercase tracking-[0.25em] text-[#71717A]">
                          Màn hình chiếu
                        </span>
                      </div>

                      {/* Seat Grid */}
                      <div className="space-y-2.5">
                        {(() => {
                          const aisleRowSet = new Set(
                            (map?.aisleRows || '')
                              .split(/[,;\s]+/)
                              .map((s) => s.trim().toUpperCase())
                              .filter(Boolean)
                          );
                          return Object.entries(rows)
                            .sort(([a], [b]) => a.localeCompare(b))
                            .map(([row, seats]) => (
                              <div key={row}>
                                <div className="flex gap-2.5 items-center justify-center">
                                  <span className="w-6 text-center text-xs font-mono-code font-medium text-[#71717A]">
                                    {row}
                                  </span>
                                  <div
                                    className="grid gap-2"
                                    style={{
                                      gridTemplateColumns: `repeat(${Math.max(
                                        ...map.seats.map((s) => s.layoutCol ?? s.seatCol)
                                      )}, 2.1rem)`,
                                    }}
                                  >
                                    {seats.map((seat) => {
                                      const isSelected = own.includes(seat.id);
                                      const selectable = canSelectSeat(seat, selectableOwnIds);
                                      const isVip = seat.seatType?.toUpperCase() === 'VIP';
                                      const isCouple = seat.seatType?.toUpperCase() === 'COUPLE';

                                      return (
                                        <button
                                          key={seat.id}
                                          type="button"
                                          style={{ gridColumn: seat.layoutCol ?? seat.seatCol }}
                                          title={`${seat.seatNumber} · ${seat.seatType} · ${formatCurrency(
                                            seat.finalPrice
                                          )} · ${seat.status}`}
                                          aria-label={`Ghế ${seat.seatNumber}`}
                                          aria-pressed={isSelected}
                                          disabled={busy || expired || !online || !selectable}
                                          onClick={() => toggle(seat)}
                                          className={`h-8 rounded-lg border text-xs font-mono-code font-semibold transition-transform active:scale-95 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed ${
                                            isSelected
                                              ? 'bg-[#D71932] border-[#D71932] text-white'
                                              : !selectable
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
                                {aisleRowSet.has(row.toUpperCase()) && (
                                  <div className="my-3 flex items-center justify-center gap-3 text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#71717A]">
                                    <span className="h-px w-16 bg-white/10" />
                                    <span>Lối đi ngang</span>
                                    <span className="h-px w-16 bg-white/10" />
                                  </div>
                                )}
                              </div>
                            ));
                        })()}
                      </div>
                    </div>
                  </div>
                ) : (
                  <Suspense
                    fallback={
                      <p role="status" className="py-20 text-center text-[#A1A1AA] text-sm">
                        Đang tải không gian phòng chiếu 3D…
                      </p>
                    }
                  >
                    <CinemaHall3D
                      seats={map.seats}
                      selectedIds={own}
                      onToggle={toggle}
                      disabled={busy || !online}
                    />
                  </Suspense>
                )}

                {own.length > 0 && !gapCheck.valid && (
                  <div
                    role="alert"
                    className="mt-5 bg-amber-950/50 border border-amber-500/40 text-amber-200 rounded-xl px-4 py-3 text-xs flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{gapCheck.message}</span>
                  </div>
                )}

                {/* Legend */}
                <div className="mt-8 pt-4 border-t border-white/8 flex flex-wrap justify-center items-center gap-5 text-xs text-[#A1A1AA]">
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-[#D71932]" />
                    <span className="text-[#F5F3EF]">Đang chọn</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-[#17171C] border border-white/15" />
                    <span>Ghế thường</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-[#1E1914] border border-amber-500/40" />
                    <span>Ghế VIP</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-[#1D151B] border border-rose-400/40" />
                    <span>Ghế đôi</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded bg-[#09090B] border border-white/5 opacity-40" />
                    <span className="text-[#71717A]">Đã bán / Đang giữ</span>
                  </div>
                </div>
              </section>

              {/* SECTION 2: CONCESSION COMBOS */}
              <section className="bg-[#101014] border border-white/10 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between mb-5 pb-4 border-b border-white/8">
                  <div>
                    <h2 className="text-lg font-semibold text-[#F5F3EF] flex items-center gap-2">
                      <Popcorn className="w-4 h-4 text-[#D71932]" /> Chọn bắp nước kèm vé
                    </h2>
                    <p className="text-xs text-[#71717A] mt-1">
                      Nhận combo trực tiếp tại quầy Concession trước giờ chiếu
                    </p>
                  </div>
                </div>

                {!combos.length ? (
                  <p className="text-xs text-[#71717A] py-6 text-center">
                    Chưa có combo bắp nước khả dụng.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {combos.map((combo) => (
                      <div
                        key={combo.id}
                        className="bg-[#17171C] border border-white/8 rounded-xl p-3.5 flex gap-3.5 items-center justify-between"
                      >
                        <img
                          src={getComboImage(combo)}
                          alt={combo.name}
                          className="w-16 h-16 rounded-lg object-cover shrink-0 border border-white/10"
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-xs sm:text-sm text-[#F5F3EF] line-clamp-1">
                            {combo.name}
                          </h3>
                          <p className="text-[11px] text-[#71717A] line-clamp-2 mt-0.5">
                            {combo.description}
                          </p>
                          <p className="text-[#F5F3EF] font-mono-code font-semibold text-xs sm:text-sm mt-1">
                            {formatCurrency(combo.price)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 bg-[#101014] p-1 rounded-lg border border-white/8">
                          <button
                            type="button"
                            disabled={busy || expired || !online || !(quantities[combo.id] > 0)}
                            aria-label={`Giảm ${combo.name}`}
                            onClick={() =>
                              setQuantities((q) => ({
                                ...q,
                                [combo.id]: Math.max(0, (q[combo.id] || 0) - 1),
                              }))
                            }
                            className="w-7 h-7 rounded bg-[#17171C] hover:bg-white/10 disabled:opacity-30 text-[#F5F3EF] flex items-center justify-center text-sm cursor-pointer"
                          >
                            −
                          </button>
                          <span className="w-5 text-center text-xs font-mono-code font-semibold text-[#F5F3EF]">
                            {quantities[combo.id] || 0}
                          </span>
                          <button
                            type="button"
                            disabled={busy || expired || !online || quantities[combo.id] >= 99}
                            aria-label={`Thêm ${combo.name}`}
                            onClick={() =>
                              setQuantities((q) => ({
                                ...q,
                                [combo.id]: (q[combo.id] || 0) + 1,
                              }))
                            }
                            className="w-7 h-7 rounded bg-[#D71932] hover:bg-[#E52840] disabled:opacity-30 text-white flex items-center justify-center text-sm cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Sticky Order Summary */}
            <aside className="bg-[#101014] border border-white/10 rounded-2xl p-6 h-fit sticky top-24 space-y-5">
              <div className="border-b border-white/8 pb-3 flex items-center justify-between">
                <h2 className="font-semibold text-sm text-[#F5F3EF]">Thông tin đặt vé</h2>
                <span className="text-[11px] text-[#71717A]">Tạm tính</span>
              </div>

              <div className="space-y-1 text-xs">
                <p className="font-semibold text-sm text-[#F5F3EF] line-clamp-1">{show?.movieTitle}</p>
                <p className="text-[#A1A1AA]">
                  {show?.cinemaName} · {show?.hallName}
                </p>
                <p className="text-[#D71932] font-mono-code font-medium pt-0.5">
                  {formatDateTime(show?.startTime)}
                </p>
              </div>

              <div className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-xs font-medium text-[#A1A1AA] flex justify-between">
                  <span>Ghế đã chọn</span>
                  <span className="text-[#F5F3EF] font-mono-code">{chosen.length} ghế</span>
                </div>
                {chosen.length > 0 ? (
                  <div className="space-y-1.5 text-xs">
                    {chosen.map((s) => (
                      <div key={s.id} className="flex justify-between items-center text-[#F5F3EF]">
                        <span>
                          Ghế {s.seatNumber} <span className="text-[#71717A]">({s.seatType})</span>
                        </span>
                        <span className="font-mono-code">{formatCurrency(s.finalPrice)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#71717A]">Chưa chọn ghế</p>
                )}
              </div>

              <div className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-xs font-medium text-[#A1A1AA] flex justify-between">
                  <span>Bắp nước</span>
                  <span className="text-[#F5F3EF] font-mono-code">
                    {selectedCombosList.reduce((acc, c) => acc + c.quantity, 0)} món
                  </span>
                </div>
                {selectedCombosList.length > 0 ? (
                  <div className="space-y-1.5 text-xs">
                    {selectedCombosList.map((item) => (
                      <div key={item.id} className="flex justify-between items-center text-[#F5F3EF]">
                        <span className="truncate pr-2">
                          {item.quantity}× {item.name}
                        </span>
                        <span className="font-mono-code shrink-0">{formatCurrency(item.total)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#71717A]">Chưa chọn bắp nước</p>
                )}
              </div>

              <div className="pt-4 border-t border-white/8">
                <div className="flex justify-between items-baseline mb-4">
                  <span className="text-xs text-[#A1A1AA]">Tổng cộng</span>
                  <span className="text-2xl font-bold text-[#F5F3EF] font-mono-code">
                    {formatCurrency(grandTotal)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!chosen.length || busy || !online}
                  onClick={handleContinue}
                  className="w-full bg-[#D71932] hover:bg-[#E52840] disabled:bg-[#17171C] disabled:text-[#71717A] text-white rounded-xl py-3.5 font-semibold text-xs uppercase tracking-wider transition active:scale-[0.98] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  TIẾP TỤC THANH TOÁN
                </button>

                <button
                  type="button"
                  disabled={!chosen.length || busy}
                  onClick={handleClearSeats}
                  className="w-full text-[#71717A] hover:text-[#F5F3EF] text-xs mt-3 transition disabled:opacity-40 cursor-pointer"
                >
                  Bỏ chọn tất cả ghế
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
