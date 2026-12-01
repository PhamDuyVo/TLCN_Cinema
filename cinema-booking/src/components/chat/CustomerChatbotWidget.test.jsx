import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CustomerChatbotWidget from './CustomerChatbotWidget';
import aiChatApi from '../../api/aiChatApi';
import { ROLES } from '../../utils/constants';

const mockNavigate = vi.fn();
const mockOpenPortal = vi.fn();
const mockToggleWatchlist = vi.fn();
let mockAuthState = { user: null };

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../hooks/useAuth', () => ({
  default: () => mockAuthState,
}));

vi.mock('../../context/WatchlistContext', () => ({
  useWatchlist: () => ({
    isWishlisted: () => false,
    toggleWatchlist: mockToggleWatchlist,
  }),
}));

vi.mock('../common/CinemaPortal', () => ({
  useCinemaPortal: () => ({
    openPortal: mockOpenPortal,
  }),
}));

vi.mock('../../api/aiChatApi', () => ({
  default: {
    sendMessage: vi.fn(),
    getHistory: vi.fn(),
    clearHistory: vi.fn(),
  },
}));

vi.mock('react-toastify', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('CustomerChatbotWidget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    mockAuthState = { user: null };
    aiChatApi.getHistory.mockResolvedValue({ success: true, data: [] });
    aiChatApi.clearHistory.mockResolvedValue({ success: true, data: null });
  });

  afterEach(cleanup);

  it('does not render for staff/admin or auth routes', () => {
    mockAuthState = { user: { id: 1, role: ROLES.STAFF } };
    const { rerender } = render(
      <MemoryRouter>
        <CustomerChatbotWidget />
      </MemoryRouter>
    );
    expect(screen.queryByRole('button', { name: /trợ lý AI/i })).toBeNull();

    mockAuthState = { user: { id: 2, role: ROLES.CUSTOMER } };
    rerender(
      <MemoryRouter>
        <CustomerChatbotWidget isAuthRoute />
      </MemoryRouter>
    );
    expect(screen.queryByRole('button', { name: /trợ lý AI/i })).toBeNull();
  });

  it('opens drawer, sends prompt, renders movie card, and executes actions', async () => {
    mockAuthState = { user: { id: 5, role: ROLES.CUSTOMER, fullName: 'Khách hàng' } };
    aiChatApi.sendMessage.mockResolvedValue({
      success: true,
      data: {
        logId: 10,
        sessionId: 'sess-test',
        reply: 'Mình tìm thấy 1 phim phù hợp:',
        intent: 'SEARCH_MOVIE',
        provider: 'mock-gemini',
        cards: [
          {
            kind: 'MOVIE',
            title: 'Lật Mặt 8',
            subtitle: 'Hành động, Gia đình',
            badge: 'T13',
            meta: ['120 phút', 'Đang chiếu'],
            actions: [
              { type: 'NAVIGATE', label: 'Chi tiết', target: '/movies/8' },
              { type: 'COPY_VOUCHER', label: 'Sao chép mã', target: 'UTE20' },
            ],
          },
        ],
        actions: [],
        quickReplies: ['Suất chiếu hôm nay'],
      },
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <MemoryRouter initialEntries={['/movies/8']}>
        <CustomerChatbotWidget />
      </MemoryRouter>
    );

    const launcher = screen.getByRole('button', { name: /Mở trợ lý AI UTE Cinema/i });
    fireEvent.click(launcher);

    expect(screen.getByRole('dialog', { name: /Trợ lý AI UTE Cinema/i })).toBeTruthy();

    const input = screen.getByPlaceholderText(/Hỏi phim, suất chiếu, khuyến mãi/i);
    fireEvent.change(input, { target: { value: 'Phim đang chiếu' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(aiChatApi.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Phim đang chiếu',
          context: { currentPath: '/movies/8', currentMovieId: 8, currentCinemaId: null },
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Lật Mặt 8')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Chi tiết/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/movies/8');

    fireEvent.click(screen.getByRole('button', { name: /Sao chép mã/i }));
    expect(writeText).toHaveBeenCalledWith('UTE20');
  });
});
