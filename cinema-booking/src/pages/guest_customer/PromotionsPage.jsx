import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CinemaReveal, StaggerGroup, StaggerItem, CINEMA_EASE } from '../../components/common/CinemaMotion';
import { Copy, Check, ArrowRight, ShieldCheck, Clock, Tag } from 'lucide-react';
import bookingApi from '../../api/bookingApi';
import { dataOf } from '../../utils/booking';
import { formatCurrency, formatDate } from '../../utils/format';

export default function PromotionsPage() {
  const [filter, setFilter] = useState('all');
  const [copiedCode, setCopiedCode] = useState('');
  const [vouchers, setVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(true);

  useEffect(() => {
    let active = true;
    bookingApi
      .getPromotions()
      .then((res) => {
        if (!active) return;
        const list = dataOf(res);
        setVouchers(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setVouchers([]);
      })
      .finally(() => {
        if (active) setLoadingVouchers(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const copyToClipboard = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2500);
  };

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

          {loadingVouchers ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-72 rounded-2xl bg-[#101014] border border-white/8 animate-pulse" />
              ))}
            </div>
          ) : vouchers.length === 0 ? (
            <div className="rounded-2xl bg-[#101014] border border-white/10 p-8 text-center text-sm text-[#A1A1AA]">
              Hiện chưa có mã giảm giá trực tuyến nào đang hoạt động.
            </div>
          ) : (
            <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {vouchers.map((v) => {
                const isPercent = (v.discountType || '').toLowerCase() === 'percent';
                const discountLabel = isPercent
                  ? `Giảm ${Number(v.discountValue ?? v.discountPercent ?? 0)}%`
                  : `Giảm ${formatCurrency(v.discountValue || 0)}`;
                const minOrderText =
                  Number(v.minOrderAmount || 0) > 0
                    ? `Đơn từ ${formatCurrency(v.minOrderAmount)}`
                    : 'Áp dụng mọi giá trị đơn';
                const maxDiscText =
                  isPercent && Number(v.maxDiscountAmount || 0) > 0
                    ? ` (tối đa ${formatCurrency(v.maxDiscountAmount)})`
                    : '';
                const expiryText = v.endDate ? formatDate(v.endDate) : 'Không giới hạn';
                const bannerSrc = v.imageUrl || '/images/concession-combo-banner.jpg';

                return (
                  <StaggerItem key={v.id || v.code}>
                    <div className="bg-[#101014] border border-white/10 rounded-2xl overflow-hidden flex flex-col justify-between h-full group hover:border-white/20 transition">
                      <div>
                        {/* Voucher Banner */}
                        <div className="relative h-36 w-full overflow-hidden bg-[#17171C]">
                          <img
                            src={bannerSrc}
                            alt={v.description || v.code}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/35 to-transparent" />
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px]">
                            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[#F5F3EF] font-semibold inline-flex items-center gap-1">
                              <Tag className="w-3 h-3 text-[#D71932]" />
                              {isPercent ? 'Ưu đãi %' : 'Giảm trực tiếp'}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[#D4D4D8] inline-flex items-center gap-1 font-mono-code">
                              <Clock className="w-3 h-3" /> {expiryText}
                            </span>
                          </div>
                          <div className="absolute bottom-2.5 left-4">
                            <p className="text-2xl font-black text-white drop-shadow font-mono-code">{discountLabel}</p>
                          </div>
                        </div>

                        <div className="p-5 pt-3">
                          <h3 className="text-base font-semibold text-[#F5F3EF] line-clamp-2">
                            {v.description || `Mã ưu đãi ${v.code}`}
                          </h3>
                          <p className="text-[11px] text-[#A1A1AA] mt-2.5 inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{minOrderText}{maxDiscText}</span>
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-3 border-t border-white/8">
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
                );
              })}
            </StaggerGroup>
          )}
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
