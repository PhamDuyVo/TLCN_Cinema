import { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import staffApi from '../../api/staffApi';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatDateTime } from '../../utils/format';
import {
  QrCode,
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Popcorn,
  RotateCcw,
} from 'lucide-react';

export default function StaffCheckInPage() {
  const [codeInput, setCodeInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inspectResult, setInspectResult] = useState(null);
  const [selectedTicketIds, setSelectedTicketIds] = useState([]);
  const [confirmedSuccess, setConfirmedSuccess] = useState(false);
  const scannerRef = useRef(null);

  const inspectCode = async (rawCode) => {
    const code = (rawCode ?? codeInput).trim();
    if (!code || busy) return;
    setBusy(true);
    setError('');
    setConfirmedSuccess(false);
    try {
      const res = dataOf(await staffApi.inspectCheckIn(code));
      setInspectResult(res);
      const validIds = (res?.tickets || [])
        .filter((t) => t.status === 'VALID' && !t.checkedInAt)
        .map((t) => t.id);
      const matchedValid = (res?.tickets || [])
        .filter((t) => t.matched && t.status === 'VALID' && !t.checkedInAt)
        .map((t) => t.id);
      setSelectedTicketIds(matchedValid.length > 0 ? matchedValid : validIds);
    } catch (e) {
      setError(errorMessage(e));
      setInspectResult(null);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!cameraOpen) return undefined;
    let scanner;
    try {
      scanner = new Html5QrcodeScanner('staff-qr-reader', { fps: 10, qrbox: 240 }, false);
      scannerRef.current = scanner;
      scanner.render(
        (decodedText) => {
          setCodeInput(decodedText);
          setCameraOpen(false);
          inspectCode(decodedText);
        },
        () => {}
      );
    } catch {
      setError('Không thể khởi tạo camera trên thiết bị này. Vui lòng nhập mã thủ công.');
      setCameraOpen(false);
    }
    return () => {
      if (scanner) {
        scanner.clear().catch(() => {});
      }
      scannerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen]);

  const handleConfirmCheckIn = async () => {
    if (!selectedTicketIds.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = dataOf(await staffApi.confirmCheckIn(selectedTicketIds));
      setInspectResult(updated);
      setConfirmedSuccess(true);
      setSelectedTicketIds([]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleDeliverCombos = async () => {
    const bookingId = inspectResult?.booking?.id;
    if (!bookingId || busy) return;
    setBusy(true);
    setError('');
    try {
      const updatedBooking = dataOf(await staffApi.deliverCombos(bookingId));
      setInspectResult((prev) => (prev ? { ...prev, booking: updatedBooking } : prev));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const resetScanner = () => {
    setCodeInput('');
    setInspectResult(null);
    setSelectedTicketIds([]);
    setConfirmedSuccess(false);
    setError('');
  };

  const booking = inspectResult?.booking;
  const tickets = inspectResult?.tickets || [];
  const selectableTickets = tickets.filter((t) => t.status === 'VALID' && !t.checkedInAt);
  const hasUndeliveredCombos =
    booking?.combos?.length > 0 && booking.combos.some((c) => !c.deliveredAt);

  return (
    <div className="max-w-5xl mx-auto space-y-6 text-[#F5F3EF]">
      <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 text-center space-y-2">
        <h1 className="text-xl font-bold text-[#F5F3EF] flex items-center justify-center gap-2">
          <QrCode className="w-6 h-6 text-[#D71932]" />
          Soát Vé QR Tại Cửa Phòng Chiếu
        </h1>
        <p className="text-xs text-[#A1A1AA]">
          Quét mã QR từ máy quét USB, camera hoặc nhập mã vé (ticketCode) / mã đơn (bookingCode)
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-950/60 border border-red-800/70 rounded-xl p-4 text-xs sm:text-sm text-red-200 flex items-center gap-2"
        >
          <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Left: Input + Camera Scanner */}
        <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inspectCode();
            }}
            className="space-y-3"
          >
            <label htmlFor="checkin-code" className="text-xs font-semibold text-[#A1A1AA] block">
              Mã QR / Mã vé / Mã đặt chỗ
            </label>
            <div className="flex gap-2">
              <input
                id="checkin-code"
                type="text"
                autoFocus
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Quét hoặc nhập mã (VD: POS... / BK... / UUID)"
                className="flex-1 bg-[#17171C] border border-white/12 rounded-xl px-3.5 py-2.5 text-sm font-mono-code text-[#F5F3EF] outline-none focus:border-[#D71932]"
              />
              <button
                type="submit"
                disabled={busy || !codeInput.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                Kiểm tra
              </button>
            </div>
          </form>

          <div className="pt-2 border-t border-white/8 space-y-3">
            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
              className="w-full py-2.5 rounded-xl bg-[#17171C] hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F5F3EF] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#D71932]" />
              {cameraOpen ? 'Tắt camera quét QR' : 'Bật camera quét QR'}
            </button>

            {cameraOpen && (
              <div
                id="staff-qr-reader"
                className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#09090B]"
              />
            )}
          </div>
        </div>

        {/* Right: Verification Result */}
        <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#F5F3EF]">
              Kết Quả Kiểm Tra Vé
            </h2>
            {inspectResult && (
              <button
                type="button"
                onClick={resetScanner}
                className="text-xs text-[#A1A1AA] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Quét tiếp
              </button>
            )}
          </div>

          {!inspectResult ? (
            <div className="bg-[#17171C] border border-white/8 rounded-xl p-10 text-center text-[#71717A]">
              <QrCode className="w-12 h-12 mx-auto mb-2 opacity-40" />
              <p className="text-xs">Đang chờ quét hoặc nhập mã vé…</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Status Banner */}
              {inspectResult.valid ? (
                <div className="bg-emerald-950/60 border border-emerald-700/70 rounded-xl p-4 text-center space-y-1">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    {confirmedSuccess ? 'CHECK-IN THÀNH CÔNG' : 'VÉ HỢP LỆ'}
                  </p>
                  <p className="text-xs text-emerald-100">{inspectResult.message}</p>
                </div>
              ) : inspectResult.resultCode === 'ALREADY_USED' ? (
                <div className="bg-amber-950/60 border border-amber-600/70 rounded-xl p-4 text-center space-y-1">
                  <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    CẢNH BÁO: VÉ ĐÃ SỬ DỤNG
                  </p>
                  <p className="text-xs text-amber-100">{inspectResult.message}</p>
                </div>
              ) : (
                <div className="bg-red-950/60 border border-red-700/70 rounded-xl p-4 text-center space-y-1">
                  <XCircle className="w-10 h-10 text-red-400 mx-auto" />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-red-300">
                    KHÔNG HỢP LỆ ({inspectResult.resultCode})
                  </p>
                  <p className="text-xs text-red-100">{inspectResult.message}</p>
                </div>
              )}

              {booking && (
                <div className="bg-[#17171C] border border-white/8 rounded-xl p-4 space-y-3 text-xs">
                  <div>
                    <p className="font-bold text-sm text-[#F5F3EF]">{booking.movieTitle}</p>
                    <p className="text-[#A1A1AA] mt-0.5">
                      {booking.cinemaName} · {booking.hallName} · {formatDateTime(booking.startTime)}
                    </p>
                    <p className="font-mono-code text-[11px] text-[#71717A] mt-1">
                      Đơn: {booking.bookingCode} · Khách: {booking.customerName || 'Khách lẻ'}
                    </p>
                  </div>

                  {/* Tickets list */}
                  <div className="border-t border-white/8 pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#A1A1AA]">Danh sách ghế</span>
                      {inspectResult.valid && selectableTickets.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTicketIds(
                              selectedTicketIds.length === selectableTickets.length
                                ? []
                                : selectableTickets.map((t) => t.id)
                            )
                          }
                          className="text-[11px] text-[#D71932] hover:underline cursor-pointer"
                        >
                          {selectedTicketIds.length === selectableTickets.length
                            ? 'Bỏ chọn tất cả'
                            : 'Chọn tất cả'}
                        </button>
                      )}
                    </div>

                    {tickets.map((t) => {
                      const used = t.status === 'USED' || Boolean(t.checkedInAt);
                      const checked = selectedTicketIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className={`flex items-center justify-between p-2.5 rounded-lg border ${
                            used
                              ? 'bg-[#09090B] border-white/5 text-[#71717A]'
                              : 'bg-[#101014] border-white/10 text-[#F5F3EF]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {inspectResult.valid && !used && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedTicketIds((prev) =>
                                    prev.includes(t.id)
                                      ? prev.filter((id) => id !== t.id)
                                      : [...prev, t.id]
                                  )
                                }
                                className="accent-[#D71932]"
                              />
                            )}
                            <span className="font-mono-code font-bold">Ghế {t.seatNumber}</span>
                          </div>
                          <span className="text-[11px] font-mono-code">
                            {used
                              ? `Đã soát ${t.checkedInAt ? formatDateTime(t.checkedInAt) : ''}`
                              : t.status}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Combos attached to booking */}
                  {booking.combos?.length > 0 && (
                    <div className="border-t border-white/8 pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#A1A1AA] flex items-center gap-1.5">
                          <Popcorn className="w-3.5 h-3.5 text-[#D71932]" /> Combo kèm đơn
                        </span>
                        {hasUndeliveredCombos && booking.status === 'PAID' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleDeliverCombos}
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Xác nhận đã giao combo
                          </button>
                        )}
                      </div>
                      {booking.combos.map((c) => (
                        <div key={c.id} className="flex justify-between text-[11px]">
                          <span>
                            {c.quantity}× {c.comboName}
                          </span>
                          <span className={c.deliveredAt ? 'text-emerald-400' : 'text-amber-300'}>
                            {c.deliveredAt ? 'Đã giao' : 'Chưa giao'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {inspectResult.valid && selectableTickets.length > 0 && (
                <button
                  type="button"
                  disabled={busy || !selectedTicketIds.length}
                  onClick={handleConfirmCheckIn}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-xs uppercase tracking-wider cursor-pointer"
                >
                  {busy
                    ? 'ĐANG XÁC NHẬN…'
                    : `XÁC NHẬN VÀO RẠP (${selectedTicketIds.length} VÉ)`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
