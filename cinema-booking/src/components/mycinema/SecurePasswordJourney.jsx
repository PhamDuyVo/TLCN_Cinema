import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import myCinemaApi from '../../api/myCinemaApi';
import useAuth from '../../hooks/useAuth';
import { CINEMA_EASE } from '../common/CinemaMotion';

function PasswordStrengthBar({ password }) {
  if (!password) return null;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;

  const labels = ['Quá yếu', 'Trung bình', 'Khá mạnh', 'Rất mạnh'];
  const colors = ['bg-rose-500', 'bg-amber-500', 'bg-sky-500', 'bg-emerald-500'];
  const idx = Math.max(0, Math.min(3, score - 1));

  return (
    <div className="space-y-1.5 mt-2">
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1 rounded-full transition-colors ${i < score ? colors[idx] : 'bg-white/10'}`}
          />
        ))}
      </div>
      <p className="text-[11px] text-[#A1A1AA]">
        Độ mạnh mật khẩu: <span className="text-[#F5F3EF] font-medium">{labels[idx]}</span>
      </p>
    </div>
  );
}

export default function SecurePasswordJourney({ user, onSuccess }) {
  const { applyAuthSession } = useAuth();
  const hasLocalPassword = user?.hasLocalPassword !== false;

  const [step, setStep] = useState(1); // 1: Request OTP, 2: Enter OTP & New Password, 3: Completed
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);

  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);

  const [challengeInfo, setChallengeInfo] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const otpInputsRef = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e) => {
    e?.preventDefault?.();
    setError('');
    if (hasLocalPassword && !currentPassword.trim()) {
      setError('Vui lòng nhập mật khẩu hiện tại để xác minh.');
      return;
    }
    setLoading(true);
    try {
      const res = await myCinemaApi.requestPasswordOtp(hasLocalPassword ? currentPassword : null);
      if (res?.success && res.data) {
        setChallengeInfo(res.data);
        setCooldown(res.data.cooldownSeconds || 60);
        setStep(2);
        setOtpDigits(['', '', '', '', '', '']);
        setTimeout(() => otpInputsRef.current[0]?.focus(), 120);
      } else {
        setError(res?.message || 'Không thể gửi mã OTP.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Không thể gửi mã OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, val) => {
    const clean = val.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, idx) => {
        next[idx] = d;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, pasted.length);
      otpInputsRef.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleConfirmPassword = async (e) => {
    e.preventDefault();
    setError('');
    const otpCode = otpDigits.join('');
    if (otpCode.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số OTP từ email.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await myCinemaApi.confirmPasswordOtp({
        otpCode,
        newPassword,
        revokeOtherSessions,
      });
      if (res?.success && res.data) {
        applyAuthSession(res.data);
        setStep(3);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setOtpDigits(['', '', '', '', '', '']);
        onSuccess?.();
      } else {
        setError(res?.message || 'Cập nhật mật khẩu thất bại.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Xác thực OTP thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#101014] border border-white/10 p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/8 pb-4">
        <div>
          <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#D71932]">
            Xác thực 2 lớp qua Email OTP
          </span>
          <h3 className="text-lg font-bold text-[#F5F3EF] mt-1">
            {hasLocalPassword ? 'Đổi mật khẩu an toàn' : 'Thiết lập mật khẩu đăng nhập'}
          </h3>
          <p className="text-xs text-[#A1A1AA] mt-1">
            {hasLocalPassword
              ? 'Xác minh mật khẩu hiện tại và nhập mã OTP 6 số gửi về email trước khi đổi mật khẩu.'
              : 'Tài khoản Google của bạn chưa có mật khẩu cục bộ. Xác thực OTP qua email để thiết lập.'}
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 text-[11px] font-mono-code">
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`px-2.5 py-1 rounded-full border transition-colors ${
                step === s
                  ? 'bg-[#D71932]/20 border-[#D71932] text-[#F5F3EF]'
                  : step > s
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-[#71717A]'
              }`}
            >
              0{s}
            </span>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.form
            key="pw-step-1"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.25, ease: CINEMA_EASE }}
            onSubmit={handleRequestOtp}
            className="space-y-4 max-w-md"
          >
            {hasLocalPassword ? (
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Mật khẩu hiện tại
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu hiện tại"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#09090B] border border-white/12 text-sm text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200">
                Mã xác thực 6 chữ số sẽ được gửi tới email <strong>{user?.email}</strong> để bạn tạo mật khẩu đăng nhập mới.
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4" />}
              {loading ? 'Đang gửi mã OTP...' : 'Gửi mã OTP xác thực'}
            </button>
          </motion.form>
        )}

        {step === 2 && (
          <motion.form
            key="pw-step-2"
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.25, ease: CINEMA_EASE }}
            onSubmit={handleConfirmPassword}
            className="space-y-5 max-w-md"
          >
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-[#A1A1AA]">
              Mã OTP 6 chữ số đã được gửi tới <span className="text-[#F5F3EF] font-medium">{challengeInfo?.maskedEmail || user?.email}</span> (hiệu lực 5 phút).
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-[#A1A1AA]">Mã xác thực OTP</label>
                <button
                  type="button"
                  disabled={cooldown > 0 || loading}
                  onClick={handleRequestOtp}
                  className="inline-flex items-center gap-1 text-[11px] text-[#D71932] hover:underline disabled:text-[#71717A] disabled:no-underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã'}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpInputsRef.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP số ${idx + 1}`}
                    className="h-12 text-center font-mono-code text-lg font-bold rounded-xl bg-[#09090B] border border-white/15 text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Mật khẩu mới (ít nhất 8 ký tự, gồm chữ & số)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#09090B] border border-white/12 text-sm text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrengthBar password={newPassword} />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Xác nhận mật khẩu mới
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090B] border border-white/12 text-sm text-[#F5F3EF] focus:border-[#D71932] focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#A1A1AA] cursor-pointer">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                className="mt-0.5 accent-[#D71932]"
              />
              <span>Đăng xuất khỏi tất cả các thiết bị khác sau khi đổi mật khẩu (khuyên dùng)</span>
            </label>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#A1A1AA] cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {loading ? 'Đang xác thực...' : 'Xác nhận đổi mật khẩu'}
              </button>
            </div>
          </motion.form>
        )}

        {step === 3 && (
          <motion.div
            key="pw-step-3"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: CINEMA_EASE }}
            className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-3"
          >
            <div className="flex items-center gap-2.5 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              Mật khẩu của bạn đã được cập nhật an toàn!
            </div>
            <p className="text-xs text-[#A1A1AA]">
              Email thông báo bảo mật đã được gửi về hộp thư của bạn. Các phiên đăng nhập khác (nếu chọn) đã được thu hồi ngay lập tức.
            </p>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-medium text-[#F5F3EF] cursor-pointer"
            >
              Hoàn tất
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
