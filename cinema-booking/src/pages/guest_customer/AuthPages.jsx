import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import useAuth from '../../hooks/useAuth';
import { toFriendlyError } from '../../components/common/CinemaStates';
import {
  Mail,
  Lock,
  User,
  Phone,
  Key,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sampleKeyframes(keyframes, t) {
  if (t <= 0) return keyframes[0];
  if (t >= 1) return keyframes[keyframes.length - 1];
  const mid = 0.45;
  if (t <= mid) {
    const local = t / mid;
    return keyframes[0].map((v, i) => lerp(v, keyframes[1][i], local));
  }
  const local = (t - mid) / (1 - mid);
  return keyframes[1].map((v, i) => lerp(v, keyframes[2][i], local));
}

function easeCinema(t) {
  // Smooth sinusoidal acceleration/deceleration so mid-flight separation is clearly visible
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

const TOP_POLY_FRAMES = [
  [0, 0, 55, 0, 44, 55, 0, 63],       // t = 0: Login (left)
  [18, -4, 72, 4, 60, 46, 14, 52],    // t = 0.45: Separated mid-flight
  [54, 0, 100, 0, 100, 57, 46, 45],   // t = 1: Register (right)
];

const BOTTOM_POLY_FRAMES = [
  [0, 63, 44, 55, 50, 100, 0, 100],   // t = 0: Login (left)
  [26, 63, 74, 56, 84, 104, 32, 100], // t = 0.45: Separated opposite mid-flight
  [46, 45, 100, 57, 100, 100, 51, 100], // t = 1: Register (right)
];

export const AuthPages = ({ gatewayPhase = 'open', onGatewaySettled, realLocation }) => {
  const [searchParams] = useSearchParams();
  const routerLocation = useLocation();
  const location = realLocation || routerLocation;
  const navigate = useNavigate();

  const deriveMode = () => {
    const sp = realLocation ? new URLSearchParams(realLocation.search) : searchParams;
    return location.pathname === '/register' || sp.get('mode') === 'register'
      ? 'register'
      : 'login';
  };

  const [mode, setMode] = useState(deriveMode);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  const morphValueRef = useRef(mode === 'register' ? 1 : 0);
  const rafRef = useRef(null);
  const gatewayProgressRef = useRef(gatewayPhase === 'entering' ? 0 : 1);
  const gatewayRafRef = useRef(null);
  const onGatewaySettledRef = useRef(onGatewaySettled);
  onGatewaySettledRef.current = onGatewaySettled;

  const visualPlaneRef = useRef(null);
  const formPlaneRef = useRef(null);
  const topShardRef = useRef(null);
  const topImgRef = useRef(null);
  const bottomShardRef = useRef(null);
  const bottomImgRef = useRef(null);
  const seamRef = useRef(null);
  const editorialRef = useRef(null);
  const loginBoxRef = useRef(null);
  const registerBoxRef = useRef(null);
  const mobileShardRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const applyMorphFrame = useCallback((t) => {
    const tp = sampleKeyframes(TOP_POLY_FRAMES, t);
    const bp = sampleKeyframes(BOTTOM_POLY_FRAMES, t);

    // Mid-flight separation curve: 0 at endpoints, 1 at t = 0.45
    const sep = Math.sin(Math.PI * t);

    if (topShardRef.current) {
      topShardRef.current.style.clipPath = `polygon(${tp[0]}% ${tp[1]}%, ${tp[2]}% ${tp[3]}%, ${tp[4]}% ${tp[5]}%, ${tp[6]}% ${tp[7]}%)`;
      topShardRef.current.style.transform = `translate3d(${(sep * -28).toFixed(1)}px, ${(sep * -18).toFixed(1)}px, 0) rotate(${(sep * -4.8).toFixed(2)}deg) scale(${(1 - sep * 0.05).toFixed(4)})`;
    }
    if (topImgRef.current) {
      topImgRef.current.style.transform = `translate3d(${(t * 10 - 5).toFixed(2)}%, 0, 0) scale(${(1.04 + sep * 0.05).toFixed(4)})`;
    }

    if (bottomShardRef.current) {
      bottomShardRef.current.style.clipPath = `polygon(${bp[0]}% ${bp[1]}%, ${bp[2]}% ${bp[3]}%, ${bp[4]}% ${bp[5]}%, ${bp[6]}% ${bp[7]}%)`;
      bottomShardRef.current.style.transform = `translate3d(${(sep * 28).toFixed(1)}px, ${(sep * 18).toFixed(1)}px, 0) rotate(${(sep * 4.8).toFixed(2)}deg) scale(${(1 - sep * 0.05).toFixed(4)})`;
    }
    if (bottomImgRef.current) {
      bottomImgRef.current.style.transform = `translate3d(${(5 - t * 10).toFixed(2)}%, 0, 0) scale(${(1.04 + sep * 0.04).toFixed(4)})`;
    }

    if (seamRef.current) {
      seamRef.current.style.opacity = (0.2 + sep * 0.7).toFixed(3);
      seamRef.current.style.left = `${(44 + t * 8).toFixed(2)}%`;
    }

    if (editorialRef.current) {
      editorialRef.current.style.left = `${(t * 50).toFixed(2)}%`;
      editorialRef.current.style.opacity = (1 - sep * 0.75).toFixed(3);
    }

    if (loginBoxRef.current) {
      const loginOp = Math.max(0, 1 - t * 2.1);
      loginBoxRef.current.style.opacity = loginOp.toFixed(3);
      loginBoxRef.current.style.transform = `translate3d(${(-t * 80).toFixed(1)}px, 0, 0)`;
    }

    if (registerBoxRef.current) {
      const regOp = Math.max(0, (t - 0.52) * 2.1);
      registerBoxRef.current.style.opacity = Math.min(1, regOp).toFixed(3);
      registerBoxRef.current.style.transform = `translate3d(${((1 - t) * 80).toFixed(1)}px, 0, 0)`;
    }

    if (mobileShardRef.current) {
      const mx1 = lerp(0, 35, t);
      const mx2 = lerp(72, 100, t);
      const mx3 = lerp(45, 100, t);
      mobileShardRef.current.style.clipPath = `polygon(${mx1.toFixed(1)}% 0%, ${mx2.toFixed(1)}% 0%, ${mx3.toFixed(1)}% 100%, 0% 72%)`;
    }
  }, []);

  useEffect(() => {
    const next = deriveMode();
    if (next !== mode) {
      setMode(next);
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [location.pathname, location.search, searchParams]);

  const applyGatewayFrame = useCallback(
    (g, currentT) => {
      const inv = 1 - g;
      const isReg = currentT >= 0.5;
      // Visual plane enters from left on Login (-105% -> 0%), from right on Register (+105% -> 0%)
      const visualDir = isReg ? 1 : -1;
      const formDir = -visualDir;

      if (visualPlaneRef.current) {
        visualPlaneRef.current.style.transform = `translate3d(${(inv * visualDir * 105).toFixed(2)}%, 0, 0)`;
      }
      if (formPlaneRef.current) {
        formPlaneRef.current.style.transform = `translate3d(${(inv * formDir * 105).toFixed(2)}%, 0, 0)`;
        if (isDesktop && g < 0.999) {
          // Exact 5-vertex complement of topShard + bottomShard with 1% overlap (no hole)
          const xTop = lerp(54, 55, currentT).toFixed(1);
          const xMid = lerp(43, 47, currentT).toFixed(1);
          const yMid = lerp(55, 45, currentT).toFixed(1);
          const xBot = lerp(49, 52, currentT).toFixed(1);
          formPlaneRef.current.style.clipPath = isReg
            ? `polygon(0% 0%, ${xTop}% 0%, ${xMid}% ${yMid}%, ${xBot}% 100%, 0% 100%)`
            : `polygon(${xTop}% 0%, 100% 0%, 100% 100%, ${xBot}% 100%, ${xMid}% ${yMid}%)`;
        } else {
          formPlaneRef.current.style.clipPath = '';
        }
      }
    },
    [isDesktop]
  );

  // Synchronously position planes before first paint so Gateway never flashes 1 frame at 0%
  useLayoutEffect(() => {
    const startG = gatewayPhase === 'entering' ? 0 : gatewayPhase === 'exiting' ? 1 : 1;
    if (gatewayPhase === 'entering') {
      gatewayProgressRef.current = 0;
    }
    applyMorphFrame(morphValueRef.current);
    applyGatewayFrame(startG, morphValueRef.current);
  }, [isDesktop, applyMorphFrame, applyGatewayFrame]);

  // Geometric Gateway transition (Customer <-> Auth)
  useEffect(() => {
    if (gatewayPhase === 'open') {
      gatewayProgressRef.current = 1;
      applyMorphFrame(morphValueRef.current);
      applyGatewayFrame(1, morphValueRef.current);
      return undefined;
    }

    const startG = gatewayProgressRef.current;
    const targetG = gatewayPhase === 'entering' ? 1 : 0;
    const duration = isDesktop
      ? gatewayPhase === 'entering'
        ? 1200
        : 950
      : 650;
    const startTime = performance.now();

    if (gatewayRafRef.current) cancelAnimationFrame(gatewayRafRef.current);

    const stepGateway = (now) => {
      const raw = Math.min(1, (now - startTime) / duration);
      const eased = easeCinema(raw);
      const currentG = lerp(startG, targetG, eased);
      gatewayProgressRef.current = currentG;

      const t = morphValueRef.current;
      applyMorphFrame(t);
      applyGatewayFrame(currentG, t);

      if (raw < 1) {
        gatewayRafRef.current = requestAnimationFrame(stepGateway);
      } else {
        gatewayProgressRef.current = targetG;
        applyGatewayFrame(targetG, t);
        gatewayRafRef.current = null;
        onGatewaySettledRef.current?.();
      }
    };

    gatewayRafRef.current = requestAnimationFrame(stepGateway);
    return () => {
      if (gatewayRafRef.current) cancelAnimationFrame(gatewayRafRef.current);
    };
  }, [gatewayPhase, isDesktop, applyMorphFrame, applyGatewayFrame]);

  // Run continuous requestAnimationFrame morph when mode changes
  useEffect(() => {
    const startVal = morphValueRef.current;
    const endVal = mode === 'register' ? 1 : 0;
    if (Math.abs(endVal - startVal) < 0.001) {
      applyMorphFrame(endVal);
      return;
    }

    const duration = 1550;
    const startTime = performance.now();

    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const step = (now) => {
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / duration);
      const eased = easeCinema(raw);
      const current = lerp(startVal, endVal, eased);
      morphValueRef.current = current;
      applyMorphFrame(current);
      applyGatewayFrame(gatewayProgressRef.current, current);

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        morphValueRef.current = endVal;
        applyMorphFrame(endVal);
        applyGatewayFrame(gatewayProgressRef.current, endVal);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [mode, applyMorphFrame, applyGatewayFrame]);

  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register State
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Registration OTP Modal State
  const [isRegOtpModalOpen, setIsRegOtpModalOpen] = useState(false);
  const [regOtpCode, setRegOtpCode] = useState('');
  const [resendTimer, setResendTimer] = useState(60);
  const [isTimerActive, setIsTimerActive] = useState(false);

  // OTP Lockout Control
  const [failedOtpCount, setFailedOtpCount] = useState(0);
  const [lockoutTimer, setLockoutTimer] = useState(0);
  const [isLockedOut, setIsLockedOut] = useState(false);

  // Forgot Password Modal State
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const { login, registerInit, verifyRegistrationOtp, googleAuth, forgotPassword, resetPassword } =
    useAuth();

  const handleTabChange = (newMode) => {
    if (newMode === mode) return;
    setMode(newMode);
    setErrorMsg('');
    setSuccessMsg('');
    navigate(newMode === 'register' ? '/register' : '/login', { replace: true });
  };

  useEffect(() => {
    let timer = null;
    if (lockoutTimer > 0) {
      setIsLockedOut(true);
      timer = setInterval(() => {
        setLockoutTimer((prev) => prev - 1);
      }, 1000);
    } else if (lockoutTimer === 0) {
      setIsLockedOut(false);
    }
    return () => clearInterval(timer);
  }, [lockoutTimer]);

  useEffect(() => {
    let interval = null;
    if (isTimerActive && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    } else if (resendTimer === 0) {
      setIsTimerActive(false);
    }
    return () => clearInterval(interval);
  }, [isTimerActive, resendTimer]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await login({ email: loginEmail, password: loginPassword });
      if (res.success) {
        const userRole = (res.data?.user?.role || '').toLowerCase();
        const targetPath =
          userRole === 'admin' ? '/admin' : userRole === 'staff' ? '/staff/pos' : '/';
        const roleLabel =
          userRole === 'admin' ? ' (Quản trị viên)' : userRole === 'staff' ? ' (Nhân viên)' : '';
        setSuccessMsg(
          `Đăng nhập thành công. Chào mừng ${res.data.user.fullName || res.data.user.full_name || 'bạn'}${roleLabel}.`
        );
        setTimeout(() => navigate(targetPath), 700);
      } else {
        setErrorMsg(res.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedEmail = regEmail.trim();
    const trimmedPhone = regPhone.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return setErrorMsg('Email không đúng định dạng. Vui lòng kiểm tra lại.');
    }
    if (!/^0\d{9}$/.test(trimmedPhone)) {
      return setErrorMsg('Số điện thoại không hợp lệ (cần đúng 10 chữ số, bắt đầu bằng 0).');
    }
    if (regPassword.length < 6) {
      return setErrorMsg('Mật khẩu phải có tối thiểu 6 ký tự.');
    }
    if (regPassword !== regConfirmPassword) {
      return setErrorMsg('Mật khẩu nhập lại không trùng khớp.');
    }

    setLoading(true);
    try {
      const res = await registerInit({
        fullName: regFullName.trim(),
        email: trimmedEmail,
        phone: trimmedPhone,
        password: regPassword,
      });

      if (res.success) {
        setSuccessMsg('Mã OTP xác thực đã được gửi tới Email của bạn.');
        setIsRegOtpModalOpen(true);
        setRegOtpCode('');
        setResendTimer(60);
        setIsTimerActive(true);
        setFailedOtpCount(0);
        setLockoutTimer(0);
        setIsLockedOut(false);
      } else {
        setErrorMsg(res.message || 'Đăng ký không thành công.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleResendRegOtp = async () => {
    if (isTimerActive || isLockedOut) return;
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await registerInit({
        fullName: regFullName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
      });
      if (res.success) {
        setSuccessMsg('Mã OTP mới đã được gửi lại tới Email của bạn.');
        setResendTimer(60);
        setIsTimerActive(true);
        setFailedOtpCount(0);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegOtpSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (isLockedOut) {
      return setErrorMsg(`Vui lòng chờ thêm ${lockoutTimer} giây trước khi nhập lại mã OTP.`);
    }
    if (!regOtpCode || regOtpCode.length !== 6) {
      return setErrorMsg('Vui lòng nhập đúng mã OTP 6 chữ số.');
    }

    setLoading(true);
    try {
      const res = await verifyRegistrationOtp({
        email: regEmail,
        fullName: regFullName,
        phone: regPhone,
        password: regPassword,
        otpCode: regOtpCode,
      });

      if (res.success) {
        setSuccessMsg(
          `Chào mừng ${regFullName} gia nhập UTE Cinema. Tài khoản đã được kích hoạt.`
        );
        setIsRegOtpModalOpen(false);
        setFailedOtpCount(0);
        setTimeout(() => navigate('/'), 900);
      } else {
        const nextFailed = failedOtpCount + 1;
        setFailedOtpCount(nextFailed);
        if (nextFailed >= 3) {
          setLockoutTimer(30);
          setIsLockedOut(true);
          setErrorMsg('Bạn đã nhập sai mã OTP 3 lần liên tiếp. Vui lòng chờ 30 giây.');
        } else {
          setErrorMsg(`Mã OTP không chính xác (Còn ${3 - nextFailed} lần thử).`);
        }
      }
    } catch (err) {
      const apiErrMsg = err.response?.data?.message || err.message || '';
      const nextFailed = failedOtpCount + 1;
      setFailedOtpCount(nextFailed);

      if (nextFailed >= 3 || apiErrMsg.includes('quá 3 lần')) {
        setLockoutTimer(30);
        setIsLockedOut(true);
        setErrorMsg('Bạn đã nhập sai mã OTP 3 lần liên tiếp. Vui lòng chờ 30 giây.');
      } else {
        setErrorMsg(
          err.response?.data?.message ||
            toFriendlyError(apiErrMsg) ||
            `Mã OTP không đúng (Còn ${3 - nextFailed} lần thử).`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const triggerGoogleOAuthPopup = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        setLoading(true);
        setErrorMsg('');
        setSuccessMsg('Đang xác thực tài khoản Google...');
        const res = await googleAuth({ token: tokenResponse.access_token });
        if (res.success) {
          const userRole = (res.data?.user?.role || '').toLowerCase();
          const targetPath =
            userRole === 'admin' ? '/admin' : userRole === 'staff' ? '/staff/pos' : '/';
          setSuccessMsg(
            `Đăng nhập Google thành công. Chào mừng ${res.data.user.fullName || res.data.user.email}.`
          );
          setTimeout(() => navigate(targetPath), 700);
        }
      } catch (err) {
        setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
      } finally {
        setLoading(false);
      }
    },
    onError: () => {
      setErrorMsg('Đăng nhập Google bị hủy hoặc gặp lỗi xác thực.');
    },
  });

  const handleGoogleAuthAction = () => {
    try {
      triggerGoogleOAuthPopup();
    } catch {
      setErrorMsg('Không thể mở đăng nhập Google. Vui lòng thử lại hoặc đăng nhập bằng email.');
    }
  };

  const handleSendForgotOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await forgotPassword(forgotEmail);
      if (res.success) {
        setSuccessMsg('Mã OTP khôi phục mật khẩu đã được gửi tới Email của bạn.');
        setForgotStep(2);
      } else {
        setErrorMsg(res.message || 'Không thể gửi mã OTP.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword.length < 6) {
      return setErrorMsg('Mật khẩu mới phải từ 6 ký tự trở lên.');
    }
    if (newPassword !== confirmNewPassword) {
      return setErrorMsg('Mật khẩu mới nhập lại không trùng khớp.');
    }

    setLoading(true);
    try {
      const res = await resetPassword({
        email: forgotEmail,
        otpCode,
        newPassword,
      });

      if (res.success) {
        setSuccessMsg('Đổi mật khẩu thành công. Bạn có thể đăng nhập ngay.');
        setTimeout(() => {
          setIsForgotModalOpen(false);
          setForgotStep(1);
          handleTabChange('login');
          setLoginEmail(forgotEmail);
        }, 900);
      } else {
        setErrorMsg(res.message || 'Đổi mật khẩu thất bại.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || toFriendlyError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full bg-[#17171C] border border-white/12 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#F5F3EF] placeholder-[#71717A] focus:outline-none focus:border-[#D71932] transition';

  const renderFeedback = () => (
    <>
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-red-200 text-xs flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-800/70 text-emerald-200 text-xs flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </>
  );

  return (
    <div className={`min-h-[calc(100vh-72px)] relative overflow-hidden ${isDesktop ? 'bg-transparent' : 'bg-[#09090B]'}`}>
      {/* Mobile Compact Geometric Visual Header */}
      {!isDesktop && (
        <div className="relative h-40 w-full overflow-hidden bg-[#101014] border-b border-white/10">
          <div ref={mobileShardRef} className="absolute inset-0">
            <img
              src="/images/auth-cinema-backdrop.jpg"
              alt=""
              className="w-full h-full object-cover opacity-75"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/45 to-transparent" />
          <div className="relative z-10 h-full flex flex-col justify-end p-5">
            <span className="text-[10px] font-mono-code uppercase tracking-[0.2em] text-[#A1A1AA]">
              UTE Cinema
            </span>
          </div>
        </div>
      )}

      {/* Persistent Unified Stage */}
      <div
        className={`relative w-full overflow-hidden ${
          isDesktop ? 'min-h-[700px] h-[calc(100vh-72px)]' : 'min-h-[560px] py-8 px-4 sm:px-6'
        }`}
      >
        {/* Single Shared Form Column Wrapper on Mobile, Dual Split Slots on Desktop */}
        <div
          ref={formPlaneRef}
          className={
            isDesktop
              ? 'relative h-full w-full bg-[#09090B] will-change-transform'
              : 'relative max-w-md mx-auto'
          }
        >
          {/* Persistent Mode Switcher on Mobile; on Desktop rendered inside active slot */}
          {!isDesktop && (
            <div className="mb-6 space-y-4">
              <div className="flex bg-[#101014] p-1 rounded-xl border border-white/10">
                {[
                  { id: 'login', label: 'Đăng nhập' },
                  { id: 'register', label: 'Đăng ký' },
                ].map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      className={`relative flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                      }`}
                    >
                      {active && (
                        <span className="absolute inset-0 bg-[#D71932] rounded-lg" />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              {renderFeedback()}
            </div>
          )}

          {/* SINGLE REGISTER FORM LAYER (Left half on Desktop, slides on Mobile) */}
          <div
            aria-hidden={mode !== 'register'}
            inert={mode !== 'register'}
            className={`${
              isDesktop
                ? 'absolute inset-y-0 left-0 w-1/2 flex items-center justify-center px-10 xl:px-16 z-20'
                : mode === 'register'
                ? 'relative z-20'
                : 'hidden'
            } ${mode === 'register' ? 'pointer-events-auto' : 'pointer-events-none'}`}
          >
            <div
              ref={registerBoxRef}
              className="w-full max-w-md space-y-5 will-change-transform"
            >
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
                  Tạo tài khoản mới
                </h1>
                <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1.5">
                  Đăng ký thành viên miễn phí với xác thực email OTP
                </p>
              </div>

              {isDesktop && mode === 'register' && renderFeedback()}

              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Họ và tên <span className="text-[#D71932]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Nguyễn Văn A"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Địa chỉ Email <span className="text-[#D71932]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="example@gmail.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Số điện thoại
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      placeholder="0912345678"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Mật khẩu <span className="text-[#D71932]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Tối thiểu 6 ký tự"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      aria-label="Hiện hoặc ẩn mật khẩu"
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Xác nhận mật khẩu <span className="text-[#D71932]">*</span>
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      placeholder="Nhập lại mật khẩu"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition cursor-pointer mt-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  <span>Tiếp tục &amp; nhận mã OTP</span>
                </button>
                <p className="text-center text-xs text-[#A1A1AA] pt-1">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabChange('login')}
                    className="text-[#D71932] hover:text-[#E52840] font-semibold transition-colors cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                </p>
              </form>
            </div>
          </div>

          {/* SINGLE LOGIN FORM LAYER (Right half on Desktop, slides on Mobile) */}
          <div
            aria-hidden={mode !== 'login'}
            inert={mode !== 'login'}
            className={`${
              isDesktop
                ? 'absolute inset-y-0 right-0 w-1/2 flex items-center justify-center px-10 xl:px-16 z-20'
                : mode === 'login'
                ? 'relative z-20'
                : 'hidden'
            } ${mode === 'login' ? 'pointer-events-auto' : 'pointer-events-none'}`}
          >
            <div
              ref={loginBoxRef}
              className="w-full max-w-md space-y-6 will-change-transform"
            >
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F3EF] tracking-tight">
                  Đăng nhập tài khoản
                </h1>
                <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1.5">
                  Truy cập vé điện tử và đặt vé nhanh tại UTE Cinema
                </p>
              </div>

              {isDesktop && mode === 'login' && renderFeedback()}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="example@gmail.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-medium text-[#A1A1AA]">Mật khẩu</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotModalOpen(true);
                        setForgotEmail(loginEmail);
                        setForgotStep(1);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-xs text-[#D71932] hover:underline font-medium cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      aria-label="Hiện hoặc ẩn mật khẩu"
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  <span>Đăng nhập</span>
                </button>

                <div className="relative my-5 text-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-white/10" />
                  </div>
                  <span className="relative bg-[#09090B] px-3 text-[11px] text-[#71717A]">
                    hoặc tiếp tục với
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleAuthAction}
                  disabled={loading}
                  className="w-full py-2.5 bg-[#17171C] hover:bg-[#1E1E25] text-[#F5F3EF] border border-white/12 rounded-xl font-medium text-xs flex items-center justify-center gap-3 transition cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.29v3.15C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.29C.47 8.21 0 10.05 0 12s.47 3.79 1.29 5.42l3.99-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.58l3.99 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                  <span>Đăng nhập với Google</span>
                </button>
                <p className="text-center text-xs text-[#A1A1AA] pt-1">
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabChange('register')}
                    className="text-[#D71932] hover:text-[#E52840] font-semibold transition-colors cursor-pointer"
                  >
                    Đăng ký
                  </button>
                </p>
              </form>
            </div>
          </div>
        </div>

        {/* DESKTOP GEOMETRIC POLYGON MORPH LAYER (Always mounted, morphs continuously across stage) */}
        {isDesktop && (
          <div ref={visualPlaneRef} className="absolute inset-0 pointer-events-none z-30 overflow-hidden will-change-transform">
            <div
              ref={seamRef}
              aria-hidden="true"
              className="absolute inset-y-0 w-32 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#D71932]/20 to-transparent blur-md"
            />

            {/* Top Polygon Shard */}
            <div
              ref={topShardRef}
              className="absolute inset-0 bg-[#121218] will-change-transform"
            >
              <img
                ref={topImgRef}
                src="/images/auth-cinema-backdrop.jpg"
                alt=""
                className="w-[115%] h-full max-w-none object-cover opacity-80 will-change-transform"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#09090B]/35 via-transparent to-[#09090B]/70" />
            </div>

            {/* Bottom Polygon Shard */}
            <div
              ref={bottomShardRef}
              className="absolute inset-0 bg-[#101014] will-change-transform"
            >
              <img
                ref={bottomImgRef}
                src="/images/cinema-hall-editorial.jpg"
                alt=""
                className="w-[115%] h-full max-w-none object-cover opacity-75 will-change-transform"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/30 to-transparent" />
            </div>

            {/* Synchronized Editorial Copy */}
            <div
              ref={editorialRef}
              className="absolute inset-y-0 w-1/2 flex flex-col justify-between p-12 z-40"
            >
              <div>
                <span className="text-[11px] font-mono-code uppercase tracking-[0.22em] text-[#F5F3EF]/80">
                  UTE Cinema Membership
                </span>
              </div>
              <div className="max-w-md space-y-3">
                <h2 className="text-4xl font-bold text-[#F5F3EF] leading-[1.15] tracking-tight drop-shadow-md">
                  {mode === 'login'
                    ? 'Mỗi suất chiếu là một trải nghiệm trọn vẹn.'
                    : 'Gia nhập cộng đồng điện ảnh UTE Cinema.'}
                </h2>
                <p className="text-sm text-[#F5F3EF]/80 leading-relaxed drop-shadow">
                  {mode === 'login'
                    ? 'Giữ ghế trực tuyến trong 5 phút, xem góc nhìn 3D thực tế và nhận vé điện tử QR tức thì.'
                    : 'Tích lũy ưu đãi thành viên, đặt vé sớm các suất chiếu IMAX và quản lý vé mọi lúc.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Registration OTP Modal */}
      {isRegOtpModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#101014] border border-white/12 rounded-2xl w-full max-w-md p-6 relative shadow-2xl">
            <button
              type="button"
              onClick={() => setIsRegOtpModalOpen(false)}
              className="absolute top-4 right-4 text-[#71717A] hover:text-[#F5F3EF] p-1.5 rounded-lg cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-[#D71932]/15 border border-[#D71932]/30 rounded-full flex items-center justify-center mx-auto mb-3">
                <Mail className="w-5 h-5 text-[#D71932]" />
              </div>
              <h3 className="text-lg font-bold text-[#F5F3EF]">Xác thực Email đăng ký</h3>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Mã OTP 6 chữ số đã được gửi tới <strong className="text-[#F5F3EF]">{regEmail}</strong>
              </p>
            </div>

            <form onSubmit={handleVerifyRegOtpSubmit} className="space-y-4">
              {isLockedOut && (
                <div className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-red-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>
                    Tạm khóa nhập mã do sai quá 3 lần. Vui lòng chờ{' '}
                    <strong className="font-mono-code text-white">{lockoutTimer}s</strong>.
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5 text-center">
                  Nhập mã OTP 6 chữ số
                </label>
                <input
                  type="text"
                  required
                  disabled={isLockedOut || loading}
                  maxLength={6}
                  placeholder={isLockedOut ? `Đã khóa (${lockoutTimer}s)` : '000000'}
                  value={regOtpCode}
                  onChange={(e) => setRegOtpCode(e.target.value)}
                  className="w-full bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl py-3 text-lg font-mono-code text-center tracking-[0.5em] text-[#F5F3EF] outline-none disabled:opacity-40"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#71717A]">
                <span>Không nhận được mã?</span>
                <button
                  type="button"
                  onClick={handleResendRegOtp}
                  disabled={isTimerActive || isLockedOut || loading}
                  className="font-medium flex items-center gap-1 text-[#D71932] hover:underline disabled:text-[#71717A] disabled:no-underline cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  {isTimerActive ? `Gửi lại (${resendTimer}s)` : 'Gửi lại mã'}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading || isLockedOut}
                className="w-full py-3 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isLockedOut ? `Chờ ${lockoutTimer}s` : 'Xác nhận & Hoàn tất'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {isForgotModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#101014] border border-white/12 rounded-2xl w-full max-w-md p-6 relative shadow-2xl">
            <button
              type="button"
              onClick={() => setIsForgotModalOpen(false)}
              className="absolute top-4 right-4 text-[#71717A] hover:text-[#F5F3EF] p-1 rounded-lg cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-[#D71932]/15 border border-[#D71932]/30 rounded-full flex items-center justify-center mx-auto mb-3">
                <Key className="w-5 h-5 text-[#D71932]" />
              </div>
              <h3 className="text-lg font-bold text-[#F5F3EF]">Khôi phục mật khẩu</h3>
              <p className="text-xs text-[#A1A1AA] mt-1">
                {forgotStep === 1
                  ? 'Nhập Email đăng ký để nhận mã OTP 6 chữ số'
                  : `Nhập mã OTP vừa gửi tới ${forgotEmail}`}
              </p>
            </div>

            {forgotStep === 1 ? (
              <form onSubmit={handleSendForgotOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Địa chỉ Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="example@gmail.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    className="w-full bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Gửi mã OTP</span>
                </button>
                <p className="text-center text-xs text-[#A1A1AA] pt-1">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabChange('login')}
                    className="text-[#D71932] hover:text-[#E52840] font-semibold transition-colors cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Mã OTP</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="000000"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-full bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] tracking-widest font-mono-code text-center outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Mật khẩu mới</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Tối thiểu 6 ký tự"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Nhập lại mật khẩu mới"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="w-full bg-[#17171C] border border-white/12 focus:border-[#D71932] rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Cập nhật mật khẩu</span>
                </button>
                <p className="text-center text-xs text-[#A1A1AA] pt-1">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabChange('login')}
                    className="text-[#D71932] hover:text-[#E52840] font-semibold transition-colors cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AuthPages;
