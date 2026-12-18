import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ManageMoviesPage, paymentMethodLabel } from '../src/pages/admin/AdminPages';
import adminApi from '../src/api/adminApi';

vi.mock('../src/api/adminApi', () => ({
  default: {
    getMovies: vi.fn(),
    deleteMovie: vi.fn(),
  },
}));

vi.mock('../src/api/mediaApi', () => ({
  mediaApi: { list: vi.fn() },
}));

const movie = {
  id: 5,
  title: 'Phim QA',
  durationMinutes: 90,
  releaseDate: '2026-12-20',
  status: 'coming_soon',
};

beforeEach(() => {
  vi.resetAllMocks();
  adminApi.getMovies.mockResolvedValue({ data: [movie] });
  adminApi.deleteMovie.mockResolvedValue({ data: null });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Admin movie management', () => {
  it('deletes a movie after confirmation and removes it from the list', async () => {
    render(<ManageMoviesPage />);

    expect(await screen.findByText('Phim QA')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));

    await waitFor(() => expect(adminApi.deleteMovie).toHaveBeenCalledWith(5));
    expect(screen.queryByText('Phim QA')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Đã xóa phim');
  });
});

describe('Admin booking payment labels', () => {
  it('keeps VNPay and PayPal distinct from counter payments', () => {
    expect(paymentMethodLabel('VNPAY')).toBe('VNPay');
    expect(paymentMethodLabel('PAYPAL')).toBe('PayPal');
    expect(paymentMethodLabel('PAY_AT_COUNTER')).toBe('Tại quầy');
    expect(paymentMethodLabel('VNPAY', true)).toBe('VNPay Online');
  });
});
