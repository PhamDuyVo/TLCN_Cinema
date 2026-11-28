# Tiến độ triển khai UTE Cinema

## Baseline 27/11/2026

- Đã đọc ba tài liệu review, router, layout, API booking, checkout, seed hiện có và trạng thái Git. Các thay đổi Customer chưa commit là nền làm việc hiện tại.
- Đã mở trang chủ trong trình duyệt. Dữ liệu phim tải thành công, lựa chọn mặc định chưa có lịch chiếu tương lai.
- Baseline trước đó gồm build PASS, lint FAIL và 28/30 test PASS. Hai test checkout tìm CTA thanh toán tại quầy trong khi trang mặc định chọn PayPal.
- Seed hiện có chỉ tạo combo khi chạy profile demo. Cần xác minh kết nối DB và tránh ghi đè lịch sử.

## Trạng thái

Phase 0 hoàn tất một phần. Phase 1 và 2 đang thực hiện. Các phase visual, motion và kiểm thử tổng thể đang chờ.

## NEXT_ACTION

Kiểm tra fixture checkout, kết nối backend và MySQL. Thực hiện seed an toàn và kiểm thử trước khi đánh giá booking.

## Cập nhật 27/11/2026

- Các thay đổi Customer hiện có trong working tree gồm giao diện, chuyển động, chọn nhanh, trailer, xác thực, đặt vé và phân tách route. Công việc chưa được xác nhận hoàn chỉnh trên tất cả hành trình.
- Đã sửa tìm kiếm trong danh mục để tìm cả phim đang chiếu và sắp chiếu, thêm tên truy cập cho ô tìm kiếm. Đã kiểm tra trên trình duyệt bằng từ khóa “Kẻ Trộm”.
- Đã thay điều khiển bao ngoài thẻ phim bằng liên kết riêng, tránh lồng nút và liên kết tương tác. Các hành động trong lớp phủ hiển thị khi nhận focus bàn phím.
- API phim và trang chủ phản hồi thành công. API lịch chiếu của phim ID 1 trả về 70 suất, trang chủ hiển thị ngày 28/11–11/12. Chưa kiểm tra toàn bộ ghế hoặc nguồn gốc của dữ liệu đã có.
- Frontend build thành công, 32 test thành công. Backend chạy 38 test, 37 thành công và 1 bỏ qua. Lint thất bại với 37 lỗi và 3 cảnh báo trên nhiều khu vực.
- Bài backend bị bỏ qua cần biến `BOOKING_TEST_DB_URL` cho kiểm thử chỉ mục MySQL. Truy cập trực tiếp `/booking/274` khi chưa đăng nhập dẫn tới `/login`, còn API ghế của suất này trả HTTP 200. Chưa xác minh luồng chọn ghế có đăng nhập.

### Còn lại

- Kiểm thử đầy đủ luồng đăng nhập, giữ ghế, combo, thanh toán thử và vé điện tử bằng dữ liệu được phép.
- Kiểm tra responsive, reduced motion, truy cập bàn phím, lỗi mạng và cách ly Admin/Staff trên runtime.
- Xử lý lint theo phạm vi phù hợp, kiểm tra dữ liệu demo và lịch sử seed, hoàn thiện các báo cáo bàn giao còn thiếu.
- Đánh giá lại hình ảnh phim, hiệu năng và chất lượng chuyển động trên từng trang. Build cảnh báo các chunk lớn hơn 500 kB.

### NEXT_ACTION hiện tại

Kiểm tra hành trình đặt vé thực tế và trạng thái dữ liệu demo, sau đó hoàn thiện các kiểm thử và báo cáo còn thiếu.
