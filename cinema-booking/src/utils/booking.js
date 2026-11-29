export function dataOf(response) {
  if (!response?.success) throw new Error(response?.message || 'Không thể tải dữ liệu.');
  return response.data;
}
export const errorMessage = (error) => error.response?.data?.message || error.message || 'Kết nối thất bại. Vui lòng thử lại.';
// Offset-less backend LocalDateTime values use Vietnam cinema time.
export function serverTime(value) {
  if (!value) return NaN;
  return Date.parse(/[zZ]$|[+-]\d\d:\d\d$/.test(value) ? value : `${value}+07:00`);
}
export function secondsRemaining(expiresAt, now = Date.now()) {
  const end = serverTime(expiresAt);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
}
export const vietnamDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const sameSeats = (a = [], b = []) => a.length === b.length && a.every(id => b.includes(id));
export const canSelectSeat = (seat, ownIds = []) => seat.status === 'AVAILABLE' || ownIds.includes(seat.id);
export const comboItems = (quantities) => Object.entries(quantities).filter(([, quantity]) => quantity > 0).map(([id, quantity]) => ({ comboId: Number(id), quantity }));
export function safeUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}

export const timedHold = (hold) => ({ ...hold, clockOffset: Number.isFinite(serverTime(hold?.serverTime)) ? serverTime(hold.serverTime) - Date.now() : 0 });

export const SINGLE_SEAT_GAP_ERROR =
  'Vui lòng không chừa 1 ghế trống bên trái hoặc bên phải của các ghế bạn đã chọn';

export function validateNoSingleSeatGap(seats = [], selectedIds = [], ownHoldIds = []) {
  if (!Array.isArray(seats) || !Array.isArray(selectedIds) || selectedIds.length === 0) {
    return { valid: true, orphanSeats: [] };
  }
  const selectedSet = new Set(selectedIds);
  const ownHoldSet = new Set(ownHoldIds);
  const isEmpty = (s) =>
    !selectedSet.has(s.id) && (s.status === 'AVAILABLE' || ownHoldSet.has(s.id));

  const byRow = new Map();
  for (const s of seats) {
    if (!byRow.has(s.seatRow)) byRow.set(s.seatRow, []);
    byRow.get(s.seatRow).push(s);
  }

  const orphanSeats = [];
  for (const rowSeats of byRow.values()) {
    if (!rowSeats.some((s) => selectedSet.has(s.id))) continue;
    const sorted = [...rowSeats].sort(
      (a, b) => (a.layoutCol ?? a.seatCol) - (b.layoutCol ?? b.seatCol)
    );

    const blocks = [];
    let currentBlock = [];
    let prevCol = null;
    for (const s of sorted) {
      const col = s.layoutCol ?? s.seatCol;
      if (prevCol !== null && col - prevCol > 1) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
      currentBlock.push(s);
      prevCol = col;
    }
    if (currentBlock.length) blocks.push(currentBlock);

    for (const block of blocks) {
      if (!block.some((s) => selectedSet.has(s.id))) continue;
      let i = 0;
      while (i < block.length) {
        if (isEmpty(block[i])) {
          const start = i;
          while (i < block.length && isEmpty(block[i])) i++;
          const end = i - 1;
          if (start === end) {
            const leftSelected = start > 0 && selectedSet.has(block[start - 1].id);
            const rightSelected = end < block.length - 1 && selectedSet.has(block[end + 1].id);
            if (leftSelected || rightSelected) {
              orphanSeats.push(block[start]);
            }
          }
        } else {
          i++;
        }
      }
    }
  }

  if (orphanSeats.length > 0) {
    return { valid: false, message: SINGLE_SEAT_GAP_ERROR, orphanSeats };
  }
  return { valid: true, orphanSeats: [] };
}

export function evaluatePromotion(promo, orderAmount = 0, now = Date.now()) {
  const amount = Math.max(0, Number(orderAmount) || 0);
  if (!promo) return { eligible: false, reason: 'Không khả dụng', estimatedDiscount: 0 };

  if (String(promo.status || '').toLowerCase() !== 'active') {
    return { eligible: false, reason: 'Chương trình tạm ngưng', estimatedDiscount: 0 };
  }

  const start = serverTime(promo.startDate);
  const end = serverTime(promo.endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return { eligible: false, reason: 'Ưu đãi không khả dụng', estimatedDiscount: 0 };
  }
  if (now < start) {
    return { eligible: false, reason: 'Chưa đến thời gian áp dụng', estimatedDiscount: 0 };
  }
  if (now >= end) {
    return { eligible: false, reason: 'Ưu đãi đã hết hạn', estimatedDiscount: 0 };
  }

  if (promo.usageLimit != null && (Number(promo.usedCount) || 0) >= Number(promo.usageLimit)) {
    return { eligible: false, reason: 'Đã hết lượt sử dụng', estimatedDiscount: 0 };
  }

  const minOrder = Number(promo.minOrderAmount) || 0;
  if (minOrder > 0 && amount < minOrder) {
    return {
      eligible: false,
      reason: 'Chưa đạt giá trị đơn tối thiểu',
      missingAmount: minOrder - amount,
      minOrderAmount: minOrder,
      estimatedDiscount: 0,
    };
  }

  const type = String(promo.discountType || '').toLowerCase();
  const value =
    promo.discountValue != null
      ? Number(promo.discountValue)
      : promo.discountPercent != null
      ? Number(promo.discountPercent)
      : NaN;
  if (!Number.isFinite(value) || value < 0) {
    return { eligible: false, reason: 'Giá trị ưu đãi không hợp lệ', estimatedDiscount: 0 };
  }

  let discount = 0;
  if (type === 'percent') {
    if (value > 100) {
      return { eligible: false, reason: 'Giá trị ưu đãi không hợp lệ', estimatedDiscount: 0 };
    }
    discount = (amount * value) / 100;
  } else if (type === 'amount' || type === 'fixed') {
    discount = value;
  } else {
    return { eligible: false, reason: 'Loại ưu đãi không hỗ trợ', estimatedDiscount: 0 };
  }

  if (promo.maxDiscountAmount != null) {
    discount = Math.min(discount, Math.max(0, Number(promo.maxDiscountAmount) || 0));
  }
  discount = Math.min(discount, amount);

  return {
    eligible: true,
    reason: '',
    estimatedDiscount: Math.round(discount),
  };
}
