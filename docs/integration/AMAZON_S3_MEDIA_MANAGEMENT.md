# UTE Cinema — Amazon S3 Integration & Unified Media Management

## 1. Kiến trúc hệ thống
- **Amazon S3 (`ute-cinema-media-2026`, `ap-southeast-2`)**: Lưu trữ file binary (ảnh poster, trailer MP4, banner, ảnh cụm rạp, phòng chiếu, ưu đãi, combo, avatar) với bucket ở chế độ private (Block Public Access).
- **Spring Boot (`S3Configuration`, `S3MediaStorageService`, `MediaAssetService`, `UnifiedMediaController`)**:
  - Xác thực quyền Admin (`@PreAuthorize("hasRole('ADMIN')")`).
  - Cấp **Presigned PUT URL** (`15 phút`) để Frontend upload trực tiếp lên S3.
  - Xác nhận upload qua `HeadObject` + kiểm tra **magic-byte signature** qua Range request (`bytes=0-15`) trước khi chuyển `MediaAsset` sang trạng thái `READY`.
  - Cấp **Presigned GET URL** (`60 phút`) khi trả DTO cho Customer/Admin; không lưu presigned URL vĩnh viễn vào MySQL.
- **MySQL (`media_assets`, `banners`, `movies`, `cinemas`, `cinema_images`, `promotions`)**: Lưu metadata, `object_key`, `storage_provider` và quan hệ tham chiếu.

## 2. Cấu trúc S3 Object Key
- `movies/posters/<uuid>.(jpg|png|webp)`
- `movies/trailers/<uuid>.(mp4|webm)`
- `banners/images/<uuid>.(jpg|png|webp)`
- `cinemas/covers/<uuid>.(jpg|png|webp)`
- `cinemas/galleries/<uuid>.(jpg|png|webp)`
- `auditoriums/images/<uuid>.(jpg|png|webp)`
- `promotions/<uuid>.(jpg|png|webp)`
- `concessions/combos/<uuid>.(jpg|png|webp)`
- `users/avatars/<uuid>.(jpg|png|webp)`

## 3. Environment Variables (`cinema-backend/.env.local`)
```env
AWS_ACCESS_KEY_ID=<your-access-key>
AWS_SECRET_ACCESS_KEY=<your-secret-key>
AWS_REGION=ap-southeast-2
AWS_S3_BUCKET=ute-cinema-media-2026
MEDIA_STORAGE_PROVIDER=s3
```
*(Không lưu credentials thật vào Git, Frontend `VITE_*`, log hoặc response.)*

## 4. API Contracts chính
- `GET /api/admin/media-library/status` — kiểm tra kết nối bucket S3.
- `GET /api/admin/media-library` — danh sách media (`search`, `mediaType`, `category`, `usage`) kèm `usageCount` và `usedIn`.
- `POST /api/admin/media-library/upload-session` — tạo `PENDING` `MediaAsset` + Presigned PUT URL.
- `POST /api/admin/media-library/{assetId}/confirm` — kiểm tra S3 object + magic bytes, chuyển `READY`.
- `POST /api/admin/media-library/upload-direct` — fallback upload qua Backend.
- `PATCH /api/admin/media-library/{assetId}` — cập nhật `displayName`, `caption`, `altText`.
- `DELETE /api/admin/media-library/{assetId}` — từ chối (`409`) nếu đang có entity tham chiếu; ngược lại xóa S3 object và đánh dấu `DELETED`.
- `GET /api/media/public/{assetId}` — cấp lại Presigned GET URL mới khi URL hết hạn trong lúc Customer đang phát video.
- `GET /api/banners` & `/api/admin/banners` — quản lý & hiển thị Banner.

## 5. Dual-Source Movie Trailer
- `trailerSourceType`: `NONE` | `YOUTUBE` | `S3`
- Phim cũ dùng YouTube URL tiếp tục hoạt động bình thường (`YOUTUBE`); Admin có thể upload trailer MP4 (`≤ 200MB`) lên S3 hoặc chuyển đổi qua lại bất kỳ lúc nào trong trang **Quản lý Phim**.
- `CinemaPortal` hỗ trợ đồng thời YouTube iframe và HTML5 `<video>` (HTTP Range seek, tự động làm mới URL khi hết hạn).

## 6. Kết quả kiểm thử
- **Live S3 E2E (`ap-southeast-2`, `ute-cinema-media-2026`)**:
  - `GET /api/admin/media-library/status` → `connected: true`.
  - Presigned PUT upload ảnh PNG → Confirm (`READY`) → Presigned GET HTTP `200` → Delete cleanup thành công.
- **Backend (`CatalogServiceTest`)**: 3/3 PASS.
- **Frontend Build (`vite build`)**: PASS (`2.02s`, 0 lỗi).
- **Frontend Unit Tests (`vitest run`)**: 6/6 files, 32/32 tests PASS.
