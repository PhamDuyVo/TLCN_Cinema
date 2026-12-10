import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Film, Calendar, Building2, Images,
  Users, Tag, Receipt, LogOut, Menu, X, ExternalLink, ShieldCheck, Popcorn
} from 'lucide-react';
import useAuth from '../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/movies', label: 'Quản lý Phim', icon: Film },
  { to: '/admin/showtimes', label: 'Quản lý Lịch Chiếu', icon: Calendar },
  { to: '/admin/cinemas', label: 'Quản lý Rạp & Phòng', icon: Building2 },
  { to: '/admin/combos', label: 'Quản lý Combo', icon: Popcorn },
  { to: '/admin/media', label: 'Thư viện Media (S3)', icon: Images },
  { to: '/admin/users', label: 'Quản lý Người Dùng', icon: Users },
  { to: '/admin/promotions', label: 'Quản lý Khuyến Mãi', icon: Tag },
  { to: '/admin/bookings', label: 'Quản lý Đơn Hàng', icon: Receipt },
];

const AdminSidebarContent = ({ onClose, onLogout }) => (
  <div className="flex flex-col h-full">
    <div className="h-16 px-5 border-b border-zinc-800/80 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-600 to-rose-700 flex items-center justify-center shadow-lg shadow-red-900/30">
          <ShieldCheck className="w-4 h-4 text-white" />
        </div>
        <div>
          <h2 className="text-sm font-black tracking-wide text-white leading-none">UTE CINEMA</h2>
          <span className="text-[10px] font-semibold tracking-widest text-red-400 uppercase">Admin Portal</span>
        </div>
      </div>
      <button
        onClick={onClose}
        className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
        aria-label="Đóng menu"
      >
        <X className="w-5 h-5" />
      </button>
    </div>

    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-red-500/15 text-red-400 border border-red-500/25 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 border border-transparent'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>

    <div className="p-3 border-t border-zinc-800/80 space-y-2">
      <a
        href="/"
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl text-xs font-medium text-zinc-300 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition"
      >
        <ExternalLink className="w-3.5 h-3.5" /> Xem trang khách hàng
      </a>
      <button
        onClick={onLogout}
        className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl text-xs font-semibold text-zinc-200 bg-zinc-800/80 hover:bg-red-600/90 hover:text-white transition cursor-pointer"
      >
        <LogOut className="w-3.5 h-3.5" /> Đăng xuất
      </button>
    </div>
  </div>
);

export const AdminLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-[#0a0a0c] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#111114] border-r border-zinc-800/80 flex-col sticky top-0 h-screen">
        <AdminSidebarContent onClose={() => setMobileOpen(false)} onLogout={handleLogout} />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-[#111114] border-r border-zinc-800 h-full z-10">
            <AdminSidebarContent onClose={() => setMobileOpen(false)} onLogout={handleLogout} />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-[#111114]/90 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-zinc-100 truncate">
                {currentNav?.label || 'Hệ Thống Quản Trị Rạp Phim'}
              </h1>
              <p className="text-[11px] text-zinc-500 hidden sm:block">UTE Cinema Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800">
              <div className="w-6 h-6 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center text-xs font-bold">
                {(user?.full_name || user?.fullName || 'A').charAt(0).toUpperCase()}
              </div>
              <span className="text-xs font-medium text-zinc-300 hidden sm:inline">
                {user?.full_name || user?.fullName || 'Administrator'}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
