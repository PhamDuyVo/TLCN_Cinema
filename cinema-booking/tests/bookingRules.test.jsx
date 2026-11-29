import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import BookingSeatPage from '../src/pages/guest_customer/BookingSeatPage';
import CheckoutPage from '../src/pages/guest_customer/CheckoutPage';
import showtimeApi from '../src/api/showtimeApi';
import bookingApi from '../src/api/bookingApi';
import {
  SINGLE_SEAT_GAP_ERROR,
  evaluatePromotion,
  validateNoSingleSeatGap,
} from '../src/utils/booking';

vi.mock('../src/api/showtimeApi', () => ({
  default: {
    getShowtimeSeats: vi.fn(),
    getHold: vi.fn(),
    putHold: vi.fn(),
    deleteHold: vi.fn(),
    startHold: vi.fn(),
    cancelHold: vi.fn(),
  },
}));

vi.mock('../src/api/bookingApi', () => ({
  default: {
    applyPromotion: vi.fn(),
    getPromotions: vi.fn(),
    getCombos: vi.fn(),
    quote: vi.fn(),
    createBooking: vi.fn(),
    getBookingDetail: vi.fn(),
    createPayPalOrder: vi.fn(),
    capturePayPalOrder: vi.fn(),
    cancelBooking: vi.fn(),
  },
}));

const ok = (data) => ({ success: true, data });

const rowSeats = [
  { id: 1, seatNumber: 'A1', seatRow: 'A', seatCol: 1, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 2, seatNumber: 'A2', seatRow: 'A', seatCol: 2, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 3, seatNumber: 'A3', seatRow: 'A', seatCol: 3, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 4, seatNumber: 'A4', seatRow: 'A', seatCol: 4, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 5, seatNumber: 'A5', seatRow: 'A', seatCol: 5, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
];

const showtime = {
  id: 7,
  movieTitle: 'Cinema Test Movie',
  cinemaName: 'UTE Cinema',
  hallName: 'Hall 1',
  startTime: '2030-01-01T13:00:00',
};

const noneHold = () => ({
  showtimeId: 7,
  seatIds: [],
  expiresAt: null,
  serverTime: new Date().toISOString(),
  status: 'NONE',
});

const activeHold = (seatIds = [1, 2]) => ({
  showtimeId: 7,
  seatIds,
  expiresAt: new Date(Date.now() + 300000).toISOString(),
  serverTime: new Date().toISOString(),
  status: 'ACTIVE',
});

beforeEach(() => {
  vi.resetAllMocks();
  showtimeApi.getShowtimeSeats.mockResolvedValue(ok({ showtime, seats: rowSeats }));
  showtimeApi.getHold.mockResolvedValue(ok(noneHold()));
  showtimeApi.startHold.mockImplementation(async (id, ids) => ok(activeHold(ids)));
  showtimeApi.cancelHold.mockResolvedValue(ok(noneHold()));
  bookingApi.getCombos.mockResolvedValue(ok([]));
  bookingApi.getPromotions.mockResolvedValue(ok([]));
  bookingApi.applyPromotion.mockResolvedValue(ok({}));
  bookingApi.quote.mockResolvedValue(
    ok({
      seatAmount: 90000,
      comboAmount: 0,
      totalAmount: 90000,
      discountAmount: 0,
      finalAmount: 90000,
      paymentMethod: 'PAYPAL',
    })
  );
});

afterEach(() => {
  cleanup();
});

describe('validateNoSingleSeatGap', () => {
  it('rejects leaving 1 empty seat on the left or right of selected seats', () => {
    expect(validateNoSingleSeatGap(rowSeats, [2]).valid).toBe(false);
    expect(validateNoSingleSeatGap(rowSeats, [2]).message).toBe(SINGLE_SEAT_GAP_ERROR);
    expect(validateNoSingleSeatGap(rowSeats, [4]).valid).toBe(false);
    expect(validateNoSingleSeatGap(rowSeats, [1, 3]).valid).toBe(false);
  });

  it('allows valid selections with 0 or 2+ empty seats on left and right', () => {
    expect(validateNoSingleSeatGap(rowSeats, [1]).valid).toBe(true);
    expect(validateNoSingleSeatGap(rowSeats, [1, 2]).valid).toBe(true);
    expect(validateNoSingleSeatGap(rowSeats, [3]).valid).toBe(true);
    expect(validateNoSingleSeatGap(rowSeats, [4, 5]).valid).toBe(true);
  });

  it('ignores pre-existing single empty seat not adjacent to user selection', () => {
    const withPreExistingGap = [
      { id: 1, seatRow: 'A', seatCol: 1, status: 'BOOKED' },
      { id: 2, seatRow: 'A', seatCol: 2, status: 'AVAILABLE' },
      { id: 3, seatRow: 'A', seatCol: 3, status: 'BOOKED' },
      { id: 4, seatRow: 'A', seatCol: 4, status: 'AVAILABLE' },
      { id: 5, seatRow: 'A', seatCol: 5, status: 'AVAILABLE' },
      { id: 6, seatRow: 'A', seatCol: 6, status: 'AVAILABLE' },
    ];
    expect(validateNoSingleSeatGap(withPreExistingGap, [4]).valid).toBe(true);
  });
});

describe('deferred 05:00 hold timer and back cancellation', () => {
  it('does not start countdown on seat click; starts hold only on Tiếp tục thanh toán after gap check', async () => {
    render(
      <MemoryRouter initialEntries={['/booking/7']}>
        <Routes>
          <Route path="/booking/:showtimeId" element={<BookingSeatPage />} />
          <Route path="/checkout" element={<div>Checkout Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    const a2 = await screen.findByRole('button', { name: 'Ghế A2' });
    fireEvent.click(a2);

    // Selecting a seat does not start hold or show countdown
    expect(showtimeApi.startHold).not.toHaveBeenCalled();
    expect(showtimeApi.putHold).not.toHaveBeenCalled();
    expect(screen.queryByText('Thời gian giữ ghế')).toBeNull();
    expect(screen.getByText(SINGLE_SEAT_GAP_ERROR)).toBeTruthy();

    // Clicking continue with single-seat gap is blocked
    fireEvent.click(screen.getByRole('button', { name: 'TIẾP TỤC THANH TOÁN' }));
    expect(showtimeApi.startHold).not.toHaveBeenCalled();

    // Select A1 as well -> no single-seat gap -> continue starts 05:00 hold
    fireEvent.click(screen.getByRole('button', { name: 'Ghế A1' }));
    fireEvent.click(screen.getByRole('button', { name: 'TIẾP TỤC THANH TOÁN' }));

    await waitFor(() => expect(showtimeApi.startHold).toHaveBeenCalledWith('7', [2, 1]));
    await screen.findByText('Checkout Route');
  });

  it('cancels hold and resets timer when clicking Quay lại chọn ghế from checkout', async () => {
    showtimeApi.getHold.mockResolvedValue(ok(activeHold([1])));
    render(
      <MemoryRouter initialEntries={['/checkout?showtimeId=7']}>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/booking/:showtimeId" element={<div>Seat Selection Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    const backBtn = await screen.findByRole('button', { name: 'Quay lại chọn ghế' });
    fireEvent.click(backBtn);

    await waitFor(() => expect(showtimeApi.cancelHold).toHaveBeenCalledWith(7));
    await screen.findByText('Seat Selection Route');
  });
});

describe('checkout selectable promotions', () => {
  it('shows eligible promotions as selectable and darkens/disables ineligible ones', async () => {
    showtimeApi.getHold.mockResolvedValue(ok(activeHold([1])));
    const now = Date.now();
    const promos = [
      {
        id: 1,
        code: 'GIAM20K',
        description: 'Giảm 20k cho đơn từ 80k',
        discountType: 'amount',
        discountValue: 20000,
        minOrderAmount: 80000,
        startDate: new Date(now - 86400000).toISOString(),
        endDate: new Date(now + 86400000).toISOString(),
        usageLimit: 100,
        usedCount: 0,
        status: 'active',
      },
      {
        id: 2,
        code: 'IMAX50K',
        description: 'Giảm 50k cho đơn từ 200k',
        discountType: 'fixed',
        discountValue: 50000,
        minOrderAmount: 200000,
        startDate: new Date(now - 86400000).toISOString(),
        endDate: new Date(now + 86400000).toISOString(),
        usageLimit: 100,
        usedCount: 0,
        status: 'active',
      },
    ];
    bookingApi.getPromotions.mockResolvedValue(ok(promos));

    expect(evaluatePromotion(promos[0], 90000, now).eligible).toBe(true);
    expect(evaluatePromotion(promos[1], 90000, now).eligible).toBe(false);

    render(
      <MemoryRouter initialEntries={['/checkout?showtimeId=7']}>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
        </Routes>
      </MemoryRouter>
    );

    const eligibleBtn = (await screen.findByText('GIAM20K')).closest('button');
    const ineligibleBtn = (await screen.findByText('IMAX50K')).closest('button');

    expect(eligibleBtn.disabled).toBe(false);
    expect(eligibleBtn.getAttribute('data-eligible')).toBe('true');

    expect(ineligibleBtn.disabled).toBe(true);
    expect(ineligibleBtn.getAttribute('data-eligible')).toBe('false');
    expect(ineligibleBtn.className).toContain('opacity-45');

    // Selecting eligible promo fills the voucher input
    fireEvent.click(eligibleBtn);
    expect(screen.getByLabelText('MÃ GIẢM GIÁ / VOUCHER').value).toBe('GIAM20K');
  });
});
