import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthPages from './AuthPages';

vi.mock('@react-oauth/google', () => ({ useGoogleLogin: () => vi.fn() }));
const { registerInit } = vi.hoisted(() => ({ registerInit: vi.fn() }));
vi.mock('../../hooks/useAuth', () => ({ default: () => ({ registerInit }) }));

afterEach(cleanup);

describe('authentication navigation', () => {
  it('opens registration directly and switches to login', async () => {
    render(<MemoryRouter initialEntries={['/register']}><AuthPages /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản mới' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập tài khoản' })).toBeTruthy();
  });

  it('blocks registration when the phone number is not exactly 10 digits', async () => {
    render(<MemoryRouter initialEntries={['/register']}><AuthPages /></MemoryRouter>);

    fireEvent.change(screen.getByPlaceholderText('Nguyễn Văn A'), { target: { value: 'QA Tester' } });
    fireEvent.change(screen.getAllByPlaceholderText('example@gmail.com')[0], { target: { value: 'qa@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('0912345678'), { target: { value: '0901234' } });
    fireEvent.change(screen.getAllByPlaceholderText('Tối thiểu 6 ký tự')[0], { target: { value: 'QaTest@123' } });
    fireEvent.change(screen.getAllByPlaceholderText('Nhập lại mật khẩu')[0], { target: { value: 'QaTest@123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục & nhận mã OTP' }));

    expect(await screen.findByText(/Số điện thoại không hợp lệ/)).toBeTruthy();
    expect(registerInit).not.toHaveBeenCalled();
  });
});
