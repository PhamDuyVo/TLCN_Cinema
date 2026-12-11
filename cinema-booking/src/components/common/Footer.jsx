import { Link } from 'react-router-dom';
import { Phone, Mail, ShieldCheck } from 'lucide-react';

export const Footer = () => {
  return (
    <footer className="w-full bg-[#09090B] border-t border-white/10 text-[#A1A1AA] text-xs mt-auto relative z-10">
      {/* Subtle Screen Technology Strip */}
      <div className="border-b border-white/6 bg-[#101014]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-4 text-[11px] font-mono-code tracking-wider text-[#71717A]">
          <span>IMAX LASER</span>
          <span>DOLBY ATMOS</span>
          <span>3D SEAT PREVIEW</span>
          <span>REALTIME RESERVATION</span>
          <span>DIGITAL QR PASS</span>
        </div>
      </div>

      {/* Main Editorial Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-4 space-y-3">
          <Link to="/" className="inline-flex items-center gap-2.5 text-[#F5F3EF]">
            <span className="w-2 h-2 rounded-full bg-[#D71932]" />
            <span className="text-base font-bold tracking-tight">UTE Cinema</span>
          </Link>
          <p className="text-xs text-[#A1A1AA] leading-relaxed max-w-sm">
            Không gian điện ảnh chuẩn quốc tế với trải nghiệm chọn ghế 3D trực quan, đặt vé trực tuyến nhanh chóng và vé QR đồng bộ tức thì.
          </p>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="text-xs font-semibold text-[#F5F3EF] tracking-wide">Khám phá</h4>
          <ul className="space-y-2.5">
            <li><Link to="/movies" className="hover:text-[#F5F3EF] transition">Phim chiếu rạp</Link></li>
            <li><Link to="/showtimes" className="hover:text-[#F5F3EF] transition">Lịch chiếu</Link></li>
            <li><Link to="/cinemas" className="hover:text-[#F5F3EF] transition">Hệ thống rạp</Link></li>
            <li><Link to="/promotions" className="hover:text-[#F5F3EF] transition">Ưu đãi</Link></li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <h4 className="text-xs font-semibold text-[#F5F3EF] tracking-wide">Tài khoản &amp; Vé</h4>
          <ul className="space-y-2.5">
            <li><Link to="/my-tickets" className="hover:text-[#F5F3EF] transition">Vé của tôi</Link></li>
            <li><Link to="/profile" className="hover:text-[#F5F3EF] transition">Hồ sơ thành viên</Link></li>
            <li><Link to="/login" className="hover:text-[#F5F3EF] transition">Đăng nhập / Đăng ký</Link></li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <h4 className="text-xs font-semibold text-[#F5F3EF] tracking-wide">Hỗ trợ khách hàng</h4>
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-[#F5F3EF] font-medium">
              <Phone className="w-3.5 h-3.5 text-[#D71932]" /> 1900 2321
            </p>
            <p className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-[#A1A1AA]" /> cskh@utecinema.vn
            </p>
            <p className="flex items-start gap-2 pt-1 text-[11px] text-[#71717A] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Thanh toán bảo mật SSL/TLS · VNPay &amp; PayPal Sandbox</span>
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <div className="border-t border-white/6 py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#71717A]">
          <p>© 2026 UTE Cinema System. All rights reserved.</p>
          <p>8:00 – 22:00 hàng ngày</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
