import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import useAuth from '../../hooks/useAuth';
import { CINEMA_EASE } from '../../components/common/CinemaMotion';
import { toFriendlyError } from '../../components/common/CinemaStates';
import {
  User,
  Mail,
  Phone,
  Lock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Key,
  Ticket,
  LogOut,
} from 'lucide-react';

export const UserProfilePage = () => {
  const { user, updateProfile, changePassword, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('info');

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await updateProfile({
        full_name: fullName,
        phone,
        avatar_url: avatarUrl,
      });
      if (res.success) {
        setSuccessMsg('Cập nhật thông tin cá nhân thành công.');
      } else {
        setErrorMsg(res.message || 'Cập nhật thất bại.');
      }
    } catch (err) {
      setErrorMsg(toFriendlyError(err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword.length < 6) {
      return setErrorMsg('Mật khẩu mới phải từ 6 ký tự trở lên.');
    }
    if (newPassword !== confirmPassword) {
      return setErrorMsg('Mật khẩu mới nhập lại không trùng khớp.');
    }

    setLoading(true);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      if (res.success) {
        setSuccessMsg('Đổi mật khẩu thành công.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setErrorMsg(res.message || 'Đổi mật khẩu thất bại.');
      }
    } catch (err) {
      setErrorMsg(toFriendlyError(err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-20 p-8 bg-[#101014] border border-white/10 rounded-2xl text-center">
        <AlertCircle className="w-10 h-10 text-[#D71932] mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-[#F5F3EF] mb-2">Bạn chưa đăng nhập</h2>
        <p className="text-xs text-[#A1A1AA] mb-6">Vui lòng đăng nhập để quản lý hồ sơ thành viên.</p>
        <Link
          to="/login"
          className="px-6 py-2.5 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-xs rounded-xl inline-block"
        >
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  const inputClass =
    'w-full bg-[#17171C] border border-white/12 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#D71932] transition';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 text-[#F5F3EF]">
      {/* Profile Header */}
      <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 sm:p-8 mb-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="relative">
            <div className="w-18 h-18 rounded-full bg-[#17171C] border border-white/15 overflow-hidden flex items-center justify-center text-[#F5F3EF] text-2xl font-bold uppercase">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
              ) : user.full_name ? (
                user.full_name.charAt(0)
              ) : (
                'U'
              )}
            </div>
            {user.is_email_verified ? (
              <span
                className="absolute -bottom-0.5 -right-0.5 bg-emerald-500 text-white p-1 rounded-full border-2 border-[#101014]"
                title="Email đã xác thực"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            ) : null}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[#F5F3EF]">{user.full_name}</h1>
              <span className="text-[11px] font-medium px-2.5 py-0.5 bg-white/8 text-[#A1A1AA] rounded">
                {user.role === 'admin'
                  ? 'Quản trị viên'
                  : user.role === 'staff'
                  ? 'Nhân viên'
                  : 'Thành viên'}
              </span>
            </div>
            <p className="text-sm text-[#A1A1AA] mt-0.5">{user.email}</p>
            <p className="text-xs text-[#71717A] mt-1 font-mono-code">
              Tham gia từ {new Date(user.created_at || Date.now()).toLocaleDateString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/my-tickets"
            className="px-4 py-2 bg-[#17171C] hover:bg-[#1E1E25] text-[#F5F3EF] font-medium text-xs rounded-xl border border-white/10 inline-flex items-center gap-2 transition"
          >
            <Ticket className="w-3.5 h-3.5 text-[#D71932]" />
            <span>Vé của tôi</span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 bg-[#17171C] hover:bg-red-950/60 text-[#A1A1AA] hover:text-red-300 font-medium text-xs rounded-xl border border-white/10 inline-flex items-center gap-2 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-[#101014] p-1 rounded-xl border border-white/10 w-fit mb-6">
        {[
          { id: 'info', label: 'Thông tin cá nhân', icon: User },
          { id: 'password', label: 'Đổi mật khẩu', icon: Key },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`relative px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="profile-tab-pill"
                  transition={{ duration: 0.24, ease: CINEMA_EASE }}
                  className="absolute inset-0 bg-[#D71932] rounded-lg"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div role="alert" className="mb-6 p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-red-200 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div role="status" className="mb-6 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-800/70 text-emerald-200 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Panel */}
      <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 sm:p-8">
        {activeTab === 'info' ? (
          <form onSubmit={handleUpdateProfile} className="space-y-5">
            <h2 className="text-base font-semibold text-[#F5F3EF] border-b border-white/8 pb-3">
              Chỉnh sửa thông tin cá nhân
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Họ và tên</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Email (Không thể thay đổi)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full bg-[#09090B] border border-white/6 text-[#71717A] rounded-xl pl-10 pr-4 py-2.5 text-sm cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Số điện thoại</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    placeholder="0912345678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Liên kết ảnh đại diện
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/avatar.jpg"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="w-full bg-[#17171C] border border-white/12 rounded-xl px-4 py-2.5 text-sm text-[#F5F3EF] focus:outline-none focus:border-[#D71932]"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Lưu thay đổi</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <h2 className="text-base font-semibold text-[#F5F3EF] border-b border-white/8 pb-3">
              Thay đổi mật khẩu bảo mật
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Mật khẩu hiện tại
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Mật khẩu mới</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Tối thiểu 6 ký tự"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-[#D71932] hover:bg-[#E52840] text-white font-semibold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Cập nhật mật khẩu</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default UserProfilePage;
