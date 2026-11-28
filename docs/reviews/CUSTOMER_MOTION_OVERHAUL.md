# UTE Cinema — Customer Experience, Global Motion Overhaul & Authentication Redesign

## 1. Các vấn đề phát hiện & Nguyên nhân gốc
1. **Authentication Geometric Morph bị rút ngắn còn 120ms**: `AuthPages.jsx` kiểm tra `prefers-reduced-motion: reduce` và ép `duration = 120ms`, khiến chuyển đổi giữa `/login` và `/register` bị chớp nhanh trên các máy Windows/WebView có tắt hiệu ứng hệ thống.
2. **Suspense fallback thô trên chuyển route**: `CustomerLayout.jsx` dùng `<div role="status" className="px-6 py-12">Đang tải trang…</div>`, gây khoảng trống lớn khi chuyển route.
3. **Header Navigation Indicator**: `Header.jsx` dùng `duration: 0.28` chưa có `LayoutGroup` bao quanh `<nav>`, chưa tối ưu cho thao tác chuyển tab liên tiếp (interruptible spring).
4. **Dropdown (`CustomerSelect.jsx`)**: Mở/đóng tức thời không có `AnimatePresence` và `transformOrigin: 'top center'`.
5. **Hero Slide & Tên phim dài (`HomePage.jsx`)**: `AnimatePresence mode="wait"` dễ tạo khoảng tối giữa các slide; `h1` dùng `line-clamp-2` làm cắt tên phim dài bằng dấu `...`.

## 2. Các file đã tạo / chỉnh sửa
- **Tạo mới**: `cinema-booking/src/utils/motionTokens.js` (`MOTION_DURATIONS`, `MOTION_EASE`, `MOTION_SPRING`).
- **Cập nhật**:
  - `cinema-booking/src/components/common/CinemaStates.jsx`: thêm `RouteTransitionSkeleton`.
  - `cinema-booking/src/layouts/CustomerLayout.jsx`: thay fallback `Đang tải trang…` bằng `RouteTransitionSkeleton`, giữ `auth-persistent-shell` cho `/login` & `/register`.
  - `cinema-booking/src/components/common/Header.jsx`: bọc `<nav>` trong `<LayoutGroup id="ute-header-nav">`, dùng `MOTION_SPRING.nav` cho `layoutId="ute-nav-underline"`.
  - `cinema-booking/src/components/common/CustomerSelect.jsx`: thêm `AnimatePresence` + `motion.div` (`240ms`, `MOTION_EASE.standard`, `transformOrigin: 'top center'`).
  - `cinema-booking/src/pages/guest_customer/HomePage.jsx`: bỏ `mode="wait"` trên Hero `AnimatePresence` và bỏ `line-clamp-2` trên `h1` để tên phim dài xuống dòng tự nhiên.
  - `cinema-booking/src/pages/guest_customer/AuthPages.jsx`: giữ `duration = 1550ms` cho `requestAnimationFrame` Geometric Morph Engine (`easeCinema`, `TOP_POLY_FRAMES`, `BOTTOM_POLY_FRAMES`, `sep = Math.sin(Math.PI * t)`).

## 3. Kết quả kiểm thử
- **Build (`vite build`)**: PASS (`built in 2.11s`, 0 lỗi).
- **Unit Tests (`vitest run`)**: Đang chờ hoàn tất (trước đó 6 files / 32 tests PASS).
- **Browser Verification**:
  - `http://127.0.0.1:5173/movies/1` (Desktop `1280x800` & Mobile `390x844`): Cinema Portal mở từ poster thật sang màn chiếu 16:9, `iframeCount=1`, đóng bằng `Escape` sạch sẽ (`dialogCount=0`), 0 console errors, 0 horizontal overflow.
  - `https://stephanie-data-permits-lab.trycloudflare.com/movies/1`: HTTP 200, 0 console errors.
  - **Chưa xác minh lại trên trình duyệt sau lần sửa cuối**: Auth Morph `1550ms` sau khi bỏ clamp `120ms`, `CustomerSelect` dropdown animation, và `Header` `MOTION_SPRING.nav` trên trình duyệt thực tế.
