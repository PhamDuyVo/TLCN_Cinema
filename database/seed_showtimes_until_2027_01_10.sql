-- =====================================================================
-- SEED DỮ LIỆU KIỂM THỬ: PHIM & SUẤT CHIẾU DÀY ĐẶC ĐẾN HẾT 10/01/2027
-- Database: movie_ticket_system_fixed1 (MySQL 8+)
-- An toàn (idempotent): KHÔNG xóa đơn đặt vé, ghế hay suất chiếu cũ.
-- =====================================================================

USE movie_ticket_system_fixed1;
SET NAMES utf8mb4;

START TRANSACTION;

-- ---------------------------------------------------------------------
-- 1. BỔ SUNG GHẾ CHO CÁC PHÒNG CHƯA CÓ GHẾ (Phòng 4, 5, 6 ở Vincom & Landmark 81)
-- Sao chép sơ đồ 48 ghế chuẩn (Hàng A-B: Standard, C-E: VIP, F: Couple) từ Phòng 2
-- ---------------------------------------------------------------------
INSERT INTO seats (room_id, seat_type_id, row_label, seat_number, layout_col, status)
SELECT r.id, tpl.seat_type_id, tpl.row_label, tpl.seat_number, tpl.layout_col, 'active'
FROM rooms r
JOIN seats tpl ON tpl.room_id = 2 AND tpl.status = 'active'
WHERE r.status = 'active'
  AND NOT EXISTS (
      SELECT 1 FROM seats existing WHERE existing.room_id = r.id
  );

-- ---------------------------------------------------------------------
-- 2. GIA HẠN NGÀY CHIẾU CHO PHIM HIỆN CÓ & THÊM 2 PHIM ĐANG CHIẾU MỚI
-- ---------------------------------------------------------------------
UPDATE movies
SET end_date = '2027-01-31'
WHERE status = 'now_showing'
  AND (end_date IS NULL OR end_date < '2027-01-31');

UPDATE movies
SET release_date = '2027-01-15', end_date = '2027-03-31'
WHERE id = 5 AND status = 'coming_soon';

UPDATE movies
SET release_date = '2027-01-22', end_date = '2027-03-31'
WHERE id = 6 AND status = 'coming_soon';

INSERT INTO movies (
    id, title, original_title, duration_minutes, release_date, end_date,
    age_rating, country, language, poster_url, banner_url, trailer_url,
    description, director, cast_names, status
) VALUES
(7, 'Những Mảnh Ghép Cảm Xúc 2', 'Inside Out 2', 96, '2026-11-15', '2027-01-31', 'P', 'Mỹ', 'Lồng tiếng / Phụ đề Tiếng Việt',
 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=500',
 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1200',
 'https://www.youtube.com/watch?v=LEjhY15eCx0',
 'Khi Riley bước vào tuổi dậy thì, trụ sở cảm xúc bất ngờ chào đón những vị khách mới đầy rắc rối như Lo Âu, Ganh Tị và Xấu Hổ.',
 'Kelsey Mann', 'Amy Poehler, Maya Hawke, Kensington Tallman, Phyllis Smith', 'now_showing'),

(8, 'Hố Đen Tử Thần (Chiếu lại IMAX)', 'Interstellar', 169, '2026-12-01', '2027-01-31', 'T13', 'Mỹ', 'Tiếng Anh - Phụ đề Tiếng Việt',
 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=500',
 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1200',
 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
 'Một nhóm nhà du hành vũ trụ vượt qua lỗ sâu không gian để tìm kiếm hành tinh mới cứu lấy tương lai của nhân loại.',
 'Christopher Nolan', 'Matthew McConaughey, Anne Hathaway, Jessica Chastain, Michael Caine', 'now_showing')
ON DUPLICATE KEY UPDATE
    title = VALUES(title),
    original_title = VALUES(original_title),
    duration_minutes = VALUES(duration_minutes),
    release_date = VALUES(release_date),
    end_date = VALUES(end_date),
    status = VALUES(status);

INSERT IGNORE INTO movie_genres (movie_id, genre_id) VALUES
(7, 5), (7, 4), (7, 7), -- Inside Out 2: Hoạt hình, Hài kịch, Phiêu lưu
(8, 6), (8, 7), (8, 8); -- Interstellar: Khoa học viễn tưởng, Phiêu lưu, Tâm lý

-- ---------------------------------------------------------------------
-- 3. SINH SUẤT CHIẾU DÀY ĐẶC TỪ HÔM NAY ĐẾN HẾT NGÀY 2027-01-10
-- 5 khung giờ/ngày (09:00, 12:15, 15:30, 18:45, 22:00) x 6 phòng ở cả 3 rạp
-- Tự động tránh trùng lịch với các suất chiếu đã có (đệm 20 phút)
-- ---------------------------------------------------------------------
SET @start_date = CURDATE();
SET @end_date   = DATE('2027-01-10');
SET @total_days = GREATEST(0, DATEDIFF(@end_date, @start_date));

INSERT INTO showtimes (movie_id, room_id, start_time, end_time, base_price, screen_format, status)
WITH RECURSIVE days AS (
    SELECT 0 AS day_offset
    UNION ALL
    SELECT day_offset + 1 FROM days WHERE day_offset < @total_days
),
slots AS (
    SELECT 0 AS slot_idx, TIME('09:00:00') AS start_clock
    UNION ALL SELECT 1, TIME('12:15:00')
    UNION ALL SELECT 2, TIME('15:30:00')
    UNION ALL SELECT 3, TIME('18:45:00')
    UNION ALL SELECT 4, TIME('22:00:00')
),
eligible_movies AS (
    SELECT
        id,
        duration_minutes,
        ROW_NUMBER() OVER (ORDER BY id) - 1 AS movie_idx,
        COUNT(*) OVER () AS movie_cnt
    FROM movies
    WHERE status = 'now_showing'
      AND duration_minutes BETWEEN 1 AND 210
),
candidates AS (
    SELECT
        m.id AS movie_id,
        r.id AS room_id,
        COALESCE(r.room_type, '2D') AS screen_format,
        TIMESTAMP(DATE_ADD(@start_date, INTERVAL d.day_offset DAY), s.start_clock) AS starts_at,
        m.duration_minutes,
        CASE
            WHEN UPPER(COALESCE(r.room_type, '2D')) = 'IMAX' THEN
                IF(s.slot_idx >= 3, 140000.00, 130000.00)
            WHEN UPPER(COALESCE(r.room_type, '2D')) = '3D' THEN
                IF(s.slot_idx >= 3, 115000.00, 105000.00)
            ELSE
                IF(s.slot_idx >= 3, 95000.00, 85000.00)
        END AS base_price
    FROM days d
    CROSS JOIN slots s
    JOIN rooms r ON r.status = 'active'
    JOIN cinemas c ON c.id = r.cinema_id AND c.status = 'active'
    JOIN eligible_movies m
      ON m.movie_idx = MOD(d.day_offset + s.slot_idx + r.id, m.movie_cnt)
    WHERE EXISTS (
        SELECT 1 FROM seats seat WHERE seat.room_id = r.id AND seat.status = 'active'
    )
)
SELECT
    c.movie_id,
    c.room_id,
    c.starts_at,
    c.starts_at + INTERVAL c.duration_minutes MINUTE AS ends_at,
    c.base_price,
    c.screen_format,
    'scheduled'
FROM candidates c
WHERE c.starts_at > NOW()
  AND NOT EXISTS (
      SELECT 1
      FROM showtimes ex
      WHERE ex.room_id = c.room_id
        AND (ex.status IS NULL OR ex.status <> 'cancelled')
        AND ex.start_time < c.starts_at + INTERVAL (c.duration_minutes + 20) MINUTE
        AND ex.end_time + INTERVAL 20 MINUTE > c.starts_at
  );

SET @inserted_showtimes = ROW_COUNT();

-- ---------------------------------------------------------------------
-- 4. TỰ ĐỘNG SINH GHẾ (showtime_seats) CHO TẤT CẢ SUẤT CHIẾU MỚI
-- ---------------------------------------------------------------------
INSERT IGNORE INTO showtime_seats (showtime_id, seat_id, status)
SELECT st.id, s.id, 'available'
FROM showtimes st
JOIN seats s ON s.room_id = st.room_id AND s.status = 'active'
WHERE st.start_time >= @start_date
  AND st.start_time < DATE_ADD(@end_date, INTERVAL 1 DAY);

SET @inserted_seats = ROW_COUNT();

COMMIT;

-- ---------------------------------------------------------------------
-- 5. THỐNG KÊ KẾT QUẢ SAU KHI CHẠY
-- ---------------------------------------------------------------------
SELECT
    @inserted_showtimes AS new_showtimes_added,
    @inserted_seats     AS new_showtime_seats_added,
    (SELECT COUNT(*) FROM movies WHERE status = 'now_showing') AS now_showing_movies,
    (SELECT COUNT(*) FROM showtimes WHERE start_time >= CURDATE() AND start_time < '2027-01-11') AS total_upcoming_showtimes_until_jan10,
    (SELECT MIN(start_time) FROM showtimes WHERE start_time >= NOW()) AS earliest_upcoming,
    (SELECT MAX(start_time) FROM showtimes) AS latest_showtime;
