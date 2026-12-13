package com.cinema.booking.repository;

import com.cinema.booking.entity.Showtime;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface ShowtimeRepository extends JpaRepository<Showtime, Long> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select s from Showtime s where s.id = :id")
    java.util.Optional<Showtime> lockById(@org.springframework.data.repository.query.Param("id") Long id);
    List<Showtime> findByMovieId(Long movieId);
    List<Showtime> findByMovieIdAndStartTimeBetween(Long movieId, LocalDateTime start, LocalDateTime end);
    List<Showtime> findByStatusAndStartTimeBetweenOrderByStartTimeAsc(String status, LocalDateTime start, LocalDateTime end);
    List<Showtime> findByHallIdInAndStartTimeBetweenOrderByStartTimeAsc(List<Long> hallIds, LocalDateTime start, LocalDateTime end);

    @org.springframework.data.jpa.repository.Query("""
            SELECT s FROM Showtime s
            WHERE s.hall.id = :hallId
              AND LOWER(s.status) <> 'cancelled'
              AND (:excludeId IS NULL OR s.id <> :excludeId)
              AND s.startTime < :effectiveEnd
              AND s.endTime > :effectiveStart
            ORDER BY s.startTime ASC
            """)
    List<Showtime> findConflictingShowtimes(
            @org.springframework.data.repository.query.Param("hallId") Long hallId,
            @org.springframework.data.repository.query.Param("effectiveStart") LocalDateTime effectiveStart,
            @org.springframework.data.repository.query.Param("effectiveEnd") LocalDateTime effectiveEnd,
            @org.springframework.data.repository.query.Param("excludeId") Long excludeId);
}
