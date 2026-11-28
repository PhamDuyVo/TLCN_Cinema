import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthPages from './AuthPages';

vi.mock('@react-oauth/google', () => ({ useGoogleLogin: () => vi.fn() }));
vi.mock('../../hooks/useAuth', () => ({ default: () => ({}) }));

afterEach(cleanup);

describe('authentication navigation', () => {
  it('opens registration directly and switches to login', async () => {
    render(<MemoryRouter initialEntries={['/register']}><AuthPages /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản mới' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập tài khoản' })).toBeTruthy();
  });
});
