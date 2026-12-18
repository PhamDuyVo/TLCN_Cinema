import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PosBookingPage, QrCheckInPage, TicketLookupPage } from '../src/pages/staff/StaffPages';
import staffApi from '../src/api/staffApi';
import showtimeApi from '../src/api/showtimeApi';
import bookingApi from '../src/api/bookingApi';

vi.mock('../src/api/staffApi', () => ({
  default: {
    getMe: vi.fn(),
    getShowtimes: vi.fn(),
    lookupCustomer: vi.fn(),
    getCombos: vi.fn(),
    toggleComboAvailability: vi.fn(),
    createPosBooking: vi.fn(),
    getShiftSummary: vi.fn(),
    inspectCheckIn: vi.fn(),
    confirmCheckIn: vi.fn(),
    searchBookings: vi.fn(),
    confirmCounterPayment: vi.fn(),
    deliverCombos: vi.fn(),
    resendEmail: vi.fn(),
  },
}));

vi.mock('../src/api/showtimeApi', () => ({
  default: {
    getShowtimeSeats: vi.fn(),
  },
}));

vi.mock('../src/api/bookingApi', () => ({
  default: {
    getCombos: vi.fn(),
    getPromotions: vi.fn(),
  },
}));

const ok = (data) => ({ success: true, data });

const showtime = {
  id: 101,
  movieId: 1,
  movieTitle: 'Avatar: Dòng Chảy Của Nước',
  hallId: 2,
  hallName: 'Phòng 02',
  screenType: '3D',
  startTime: '2030-01-01T14:15:00',
  basePrice: 90000,
  totalSeats: 48,
  availableSeats: 46,
};

const seats = [
  { id: 1, seatNumber: 'A1', seatRow: 'A', seatCol: 1, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 2, seatNumber: 'A2', seatRow: 'A', seatCol: 2, seatType: 'Standard', finalPrice: 90000, status: 'AVAILABLE' },
  { id: 3, seatNumber: 'A3', seatRow: 'A', seatCol: 3, seatType: 'VIP', finalPrice: 105000, status: 'BOOKED' },
];

beforeEach(() => {
  vi.resetAllMocks();
  staffApi.getShowtimes.mockResolvedValue(ok([showtime]));
  staffApi.getCombos.mockResolvedValue(ok([{ id: 5, name: 'Combo Solo', price: 79000, isAvailable: true }]));
  showtimeApi.getShowtimeSeats.mockResolvedValue(ok({ showtime, seats }));
  bookingApi.getCombos.mockResolvedValue(ok([{ id: 5, name: 'Combo Solo', price: 79000 }]));
  bookingApi.getPromotions.mockResolvedValue(ok([]));
});

afterEach(() => {
  cleanup();
});

describe('Staff POS page', () => {
  it('loads cinema showtimes, selects seats and combo, calculates cash change, and issues printable ticket', async () => {
    staffApi.createPosBooking.mockResolvedValue(
      ok({
        id: 55,
        bookingCode: 'POS123456',
        status: 'PAID',
        movieTitle: 'Avatar: Dòng Chảy Của Nước',
        cinemaName: 'UTE Cinema Thủ Đức',
        hallName: 'Phòng 02',
        screenType: '3D',
        startTime: '2030-01-01T14:15:00',
        finalAmount: 169000,
        paymentMethod: 'CASH',
        cashReceived: 200000,
        changeAmount: 31000,
        tickets: [
          {
            id: 1,
            ticketCode: 'QR-TICKET-1',
            qrPayload: 'QR-TICKET-1',
            seatNumber: 'A1',
            seatType: 'Standard',
            price: 90000,
            status: 'VALID',
          },
        ],
        combos: [{ id: 1, comboId: 5, comboName: 'Combo Solo', quantity: 1, subtotal: 79000 }],
      })
    );

    render(
      <MemoryRouter>
        <PosBookingPage />
      </MemoryRouter>
    );

    await screen.findByText('Avatar: Dòng Chảy Của Nước');
    const seatA1 = await screen.findByRole('button', { name: 'Ghế POS A1' });
    fireEvent.click(seatA1);
    expect(screen.getByRole('button', { name: 'Ghế POS A3' }).disabled).toBe(true);

    fireEvent.click(await screen.findByRole('button', { name: 'Thêm POS Combo Solo' }));
    fireEvent.change(screen.getByLabelText('Tiền khách đưa (VND)'), {
      target: { value: '200000' },
    });

    fireEvent.click(screen.getByRole('button', { name: /XÁC NHẬN THANH TOÁN & IN VÉ/ }));

    await waitFor(() =>
      expect(staffApi.createPosBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          showtimeId: 101,
          seatIds: [1],
          combos: [{ comboId: 5, quantity: 1 }],
          paymentMethod: 'CASH',
          cashReceived: 200000,
        })
      )
    );

    await screen.findByText('Phiếu Vé & Hóa Đơn POS');
    expect(screen.getByText('POS123456')).toBeTruthy();
    expect(screen.getByText('QR-TICKET-1')).toBeTruthy();
  });
});

describe('Staff QR Check-in page', () => {
  it('inspects valid code and confirms check-in, and renders already-used warning', async () => {
    staffApi.inspectCheckIn.mockResolvedValueOnce(
      ok({
        valid: true,
        resultCode: 'VALID',
        message: 'Vé hợp lệ! Sẵn sàng xác nhận vào rạp.',
        booking: {
          id: 70,
          bookingCode: 'BK999',
          status: 'PAID',
          movieTitle: 'Lật Mặt 8',
          cinemaName: 'UTE Cinema Thủ Đức',
          hallName: 'Phòng 01',
          startTime: '2030-01-01T19:00:00',
          customerName: 'Nguyễn Văn A',
          combos: [],
        },
        tickets: [
          {
            id: 901,
            ticketCode: 'TCK-901',
            seatNumber: 'B3',
            status: 'VALID',
            checkedInAt: null,
            matched: true,
          },
        ],
      })
    );

    staffApi.confirmCheckIn.mockResolvedValueOnce(
      ok({
        valid: true,
        resultCode: 'VALID',
        message: 'Đã check-in thành công 1 vé vào phòng chiếu!',
        booking: {
          id: 70,
          bookingCode: 'BK999',
          status: 'PAID',
          movieTitle: 'Lật Mặt 8',
          cinemaName: 'UTE Cinema Thủ Đức',
          hallName: 'Phòng 01',
          startTime: '2030-01-01T19:00:00',
          customerName: 'Nguyễn Văn A',
          combos: [],
        },
        tickets: [
          {
            id: 901,
            ticketCode: 'TCK-901',
            seatNumber: 'B3',
            status: 'USED',
            checkedInAt: '2030-01-01T18:45:00',
            matched: true,
          },
        ],
      })
    );

    render(
      <MemoryRouter>
        <QrCheckInPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Mã QR / Mã vé / Mã đặt chỗ'), {
      target: { value: 'TCK-901' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));

    await screen.findByText('VÉ HỢP LỆ');
    fireEvent.click(screen.getByRole('button', { name: /XÁC NHẬN VÀO RẠP/ }));
    await waitFor(() => expect(staffApi.confirmCheckIn).toHaveBeenCalledWith([901]));
    await screen.findByText('CHECK-IN THÀNH CÔNG');

    // Duplicate scan warning
    staffApi.inspectCheckIn.mockResolvedValueOnce(
      ok({
        valid: false,
        resultCode: 'ALREADY_USED',
        message: 'Ghế B3 đã được sử dụng (check-in lúc 18:45 01/01/2030). Cảnh báo quét trùng!',
        booking: { id: 70, bookingCode: 'BK999', status: 'PAID', movieTitle: 'Lật Mặt 8', combos: [] },
        tickets: [{ id: 901, ticketCode: 'TCK-901', seatNumber: 'B3', status: 'USED', checkedInAt: '2030-01-01T18:45:00' }],
      })
    );

    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra/ }));
    await screen.findByText('CẢNH BÁO: VÉ ĐÃ SỬ DỤNG');
  });
});

describe('Staff Booking Lookup page', () => {
  it('displays bookings, confirms counter payment, delivers combos, and resends email', async () => {
    const pendingBooking = {
      id: 88,
      bookingCode: 'BK888',
      status: 'PENDING_PAYMENT',
      movieTitle: 'Dune 2',
      cinemaName: 'UTE Cinema Thủ Đức',
      hallName: 'Phòng 03',
      startTime: '2030-01-01T20:00:00',
      customerName: 'Trần Thị B',
      customerPhone: '0909123456',
      customerEmail: 'b@example.com',
      finalAmount: 199000,
      paymentMethod: 'PAY_AT_COUNTER',
      tickets: [{ id: 10, seatNumber: 'C1', status: 'VALID' }],
      combos: [{ id: 20, comboName: 'Combo Đôi', quantity: 1, deliveredAt: null }],
    };

    staffApi.searchBookings.mockResolvedValue(ok([pendingBooking]));
    staffApi.confirmCounterPayment.mockResolvedValue(
      ok({ ...pendingBooking, status: 'PAID', paymentMethod: 'CASH' })
    );
    staffApi.deliverCombos.mockResolvedValue(
      ok({
        ...pendingBooking,
        status: 'PAID',
        combos: [{ id: 20, comboName: 'Combo Đôi', quantity: 1, deliveredAt: '2030-01-01T19:30:00' }],
      })
    );
    staffApi.resendEmail.mockResolvedValue(ok(null));

    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TicketLookupPage />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findAllByText('BK888');
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thu tiền' }));
    await waitFor(() =>
      expect(staffApi.confirmCounterPayment).toHaveBeenCalledWith(88, {
        paymentMethod: 'CASH',
        cashReceived: 199000,
      })
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đã giao combo' }));
    await waitFor(() => expect(staffApi.deliverCombos).toHaveBeenCalledWith(88));

    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email vé' }));
    await waitFor(() => expect(staffApi.resendEmail).toHaveBeenCalledWith(88));
  });
});
