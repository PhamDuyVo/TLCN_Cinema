import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CinemaReveal, StaggerGroup, StaggerItem, CINEMA_EASE } from '../../components/common/CinemaMotion';
import { Copy, Check, ArrowRight, ShieldCheck, Clock } from 'lucide-react';

export default function PromotionsPage() {
  const [filter, setFilter] = useState('all');
  const [copiedCode, setCopiedCode] = useState('');

  const copyToClipboard = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2500);
  };

  const vouchers = [
    {
      code: 'UTECINEMA20',
      title: 'Chào bạn mới — Giảm 20.000đ',
      discount: '20.000 đ',
      minSpend: 'Đơn từ 80.000đ',
      expiry: '31/12/2026',
      tag: 'Lần đầu đặt vé',
      description: 'Dành riêng cho khách hàng lần đầu đặt vé trực tuyến tại UTE Cinema cho mọi suất chiếu.',
    },
    {
      code: 'VIP20',
      title: 'Ưu đãi thành viên — Giảm 20%',
      discount: 'Giảm 20%',
      minSpend: 'Đơn từ 100.000đ (tối đa 50k)',
      expiry: '31/12/2026',
      tag: 'Thành viên',
      description: 'Giảm 20% tổng giá trị đơn hàng vé và bắp nước khi đặt trực tuyến các ngày trong tuần.',
    },
    {
      code: 'GIAM30K',
      title: 'Siêu hội xem phim — Giảm 30.000đ',
      discount: '30.000 đ',
      minSpend: 'Đơn từ 150.000đ',
      expiry: '31/12/2026',
      tag: 'Nhóm & Combo',
      description: 'Áp dụng cho nhóm bạn và gia đình khi đặt từ 2 vé trở lên kèm combo bắp nước.',
    },
  ];

  const programs = [
    {
      id: 'c-student',
      title: 'UTE Student — Đồng giá 45.000đ Học sinh & Sinh viên',
      subtitle: 'Áp dụng cho học sinh, sinh viên và khán giả dưới 22 tuổi',
      image: '/images/auth-cinema-backdrop.jpg',
      category: 'ticket',
      tag: 'HSSV & U22',
      details: [
        'Đồng giá vé 2D chỉ 45.000 VNĐ từ Thứ 2 đến Thứ 6.',
        'Xuất trình thẻ Học sinh / Sinh viên hoặc CCCD dưới 22 tuổi khi nhận vé tại quầy.',
        'Không áp dụng cho ngày Lễ, Tết hoặc các suất chiếu sớm đặc biệt.',
      ],
    },
    {
      id: 'c-wednesday',
      title: 'Thứ 4 Vui Vẻ — Đồng giá 50.000đ mọi suất chiếu',
      subtitle: 'Áp dụng cho toàn bộ khách hàng tại hệ thống UTE Cinema',
      image: '/images/cinema-hall-editorial.jpg',
      category: 'ticket',
      tag: 'Thứ 4 hàng tuần',
      details: [
        'Vé 2D chỉ 50.000 VNĐ cho tất cả suất chiếu vào ngày Thứ Tư hàng tuần.',
        'Áp dụng đồng thời khi đặt vé trực tuyến lẫn tại quầy.',
        'Không áp dụng vào các ngày Thứ Tư trùng với Lễ, Tết.',
      ],
    },
    {
      id: 'combo-popcorn',
      title: 'Combo Bắp Nước — Tiết kiệm đến 25% khi đặt trước',
      subtitle: 'Bắp rang bơ caramel giòn rụm cùng nước ngọt mát lạnh',
      image: '/images/concession-combo-banner.jpg',
      category: 'combo',
      tag: 'Bắp & Nước',
      details: [
        'Giảm trực tiếp đến 25% khi chọn kèm combo bắp nước ngay tại bước chọn ghế.',
        'Combo luôn được chuẩn bị mới trước giờ chiếu tại quầy Concession.',
      ],
    },
  ];

  const filteredPrograms = filter === 'all' ? programs : programs.filter((p) => p.category === filter);

  return (
    <div className="min-h-screen text-[#F5F3EF] pb-24">
      {/* Header */}
      <div className="border-b border-white/8 bg-[#101014] py-12 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <p className="text-[11px] font-mono-code uppercase tracking-[0.2em] text-[#71717A] mb-2">
            Khuyến mãi &amp; Đặc quyền
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#F5F3EF] tracking-tight">
            Ưu đãi tại UTE Cinema
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-2 max-w-xl">
            Sao chép mã giảm giá để áp dụng trực tiếp tại bước thanh toán hoặc theo dõi các chương trình vé ưu đãi hàng tuần.
          </p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-12 space-y-16">
        {/* Voucher Strip */}
        <section>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#F5F3EF]">Mã giảm giá trực tuyến</h2>
            <span className="text-xs text-[#71717A]">Nhập mã ở bước thanh toán</span>
          </div>

          <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {vouchers.map((v) => (
              <StaggerItem key={v.code}>
                <div className="bg-[#101014] border border-white/10 rounded-2xl p-6 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A] mb-3">
                      <span className="px-2.5 py-0.5 rounded bg-white/8 text-[#F5F3EF] font-medium">
                        {v.tag}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-code">
                        <Clock className="w-3 h-3" /> {v.expiry}
                      </span>
                    </div>

                    <p className="text-2xl font-bold text-[#D71932] font-mono-code">{v.discount}</p>
                    <h3 className="text-base font-semibold text-[#F5F3EF] mt-1">{v.title}</h3>
                    <p className="text-xs text-[#A1A1AA] mt-2 leading-relaxed">{v.description}</p>
                    <p className="text-[11px] text-[#71717A] mt-3 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> {v.minSpend}
                    </p>
                  </div>

                  <div className="pt-4 mt-5 border-t border-white/8 space-y-3">
                    <div className="flex items-center justify-between gap-2 bg-[#17171C] px-3 py-2 rounded-xl border border-dashed border-white/15">
                      <code className="font-mono-code font-semibold text-sm text-[#F5F3EF] tracking-wider">
                        {v.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(v.code)}
                        className="px-3 py-1.5 rounded-lg bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {copiedCode === v.code ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Đã chép
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Sao chép
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </section>

        {/* Editorial Programs */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-4 border-b border-white/8">
            <h2 className="text-xl sm:text-2xl font-bold text-[#F5F3EF]">Chương trình định kỳ</h2>

            <div className="flex items-center gap-1 bg-[#101014] p-1 rounded-xl border border-white/8">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'ticket', label: 'Ưu đãi vé' },
                { id: 'combo', label: 'Bắp nước' },
              ].map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="promo-filter-pill"
                        transition={{ duration: 0.25, ease: CINEMA_EASE }}
                        className="absolute inset-0 bg-[#D71932] rounded-lg"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-6">
            {filteredPrograms.map((p) => (
              <CinemaReveal key={p.id}>
                <article className="bg-[#101014] border border-white/10 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
                  <div className="md:col-span-5 relative h-56 sm:h-64 md:h-full md:min-h-[280px] bg-[#17171C]">
                    <img
                      src={p.image}
                      alt={p.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-4">
                    <div>
                      <span className="inline-block text-[11px] font-medium px-2.5 py-0.5 rounded bg-white/8 text-[#F5F3EF] mb-3">
                        {p.tag}
                      </span>
                      <h3 className="text-xl font-bold text-[#F5F3EF] leading-snug">{p.title}</h3>
                      <p className="text-xs text-[#A1A1AA] mt-1">{p.subtitle}</p>
                      <ul className="mt-4 space-y-2 border-t border-white/8 pt-4">
                        {p.details.map((d, idx) => (
                          <li key={idx} className="text-xs sm:text-sm text-[#A1A1AA] flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D71932] mt-2 shrink-0" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2">
                      <Link
                        to="/showtimes"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs font-semibold transition"
                      >
                        <span>Đặt vé ngay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              </CinemaReveal>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
