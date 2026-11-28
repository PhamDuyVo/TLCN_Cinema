-- Explicit, development/demo-only refresh. Run against the intended demo schema.
-- Requires MySQL 8+. Existing shows, seats, holds and transactions are untouched.
-- Run when administrators are not editing the schedule.
SET @refresh_lock = GET_LOCK(CONCAT(DATABASE(), ':ute_demo_showtimes'), 10);
SET @business_today = DATE(UTC_TIMESTAMP() + INTERVAL 7 HOUR);

START TRANSACTION;

INSERT INTO showtimes (movie_id, room_id, start_time, end_time, base_price, screen_format, status)
WITH RECURSIVE days AS (
  SELECT 0 AS day_offset
  UNION ALL
  SELECT day_offset + 1 FROM days WHERE day_offset < 14
), slots AS (
  SELECT 10 AS hour_of_day, 0 AS slot_index
  UNION ALL SELECT 14, 1
  UNION ALL SELECT 18, 2
), eligible_movies AS (
  SELECT id, duration_minutes, release_date, end_date,
         ROW_NUMBER() OVER (ORDER BY id) - 1 AS movie_index,
         COUNT(*) OVER () AS movie_count
  FROM movies
  WHERE status = 'now_showing' AND duration_minutes BETWEEN 1 AND 210
    AND release_date <= @business_today
    AND (end_date IS NULL OR end_date >= @business_today + INTERVAL 14 DAY)
), candidates AS (
  SELECT m.id AS movie_id, r.id AS room_id, r.room_type,
         TIMESTAMP(@business_today + INTERVAL d.day_offset DAY,
                   MAKETIME(s.hour_of_day, 0, 0)) AS starts_at,
         m.duration_minutes
  FROM days d
  CROSS JOIN slots s
  JOIN rooms r ON r.status = 'active'
  JOIN cinemas c ON c.id = r.cinema_id AND c.status = 'active'
  JOIN eligible_movies m
    ON m.movie_index = MOD(d.day_offset + s.slot_index + r.id, m.movie_count)
  WHERE EXISTS (SELECT 1 FROM seats seat WHERE seat.room_id = r.id AND seat.status = 'active')
)
SELECT candidate.movie_id, candidate.room_id, candidate.starts_at,
       candidate.starts_at + INTERVAL candidate.duration_minutes MINUTE,
       85000.00, COALESCE(candidate.room_type, '2D'), 'scheduled'
FROM candidates candidate
WHERE @refresh_lock = 1
  AND candidate.starts_at > UTC_TIMESTAMP() + INTERVAL 7 HOUR
  AND NOT EXISTS (
    SELECT 1 FROM showtimes existing
    WHERE existing.room_id = candidate.room_id AND (existing.status IS NULL OR existing.status <> 'cancelled')
      AND existing.start_time < candidate.starts_at + INTERVAL (candidate.duration_minutes + 30) MINUTE
      AND existing.end_time + INTERVAL 30 MINUTE > candidate.starts_at
  );

SELECT ROW_COUNT() AS inserted_showtimes;
COMMIT;
DO RELEASE_LOCK(CONCAT(DATABASE(), ':ute_demo_showtimes'));
