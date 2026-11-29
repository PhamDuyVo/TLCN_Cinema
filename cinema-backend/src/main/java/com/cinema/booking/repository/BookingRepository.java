package com.cinema.booking.repository;

import com.cinema.booking.entity.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface BookingRepository extends JpaRepository<Booking, Long> {
    Optional<Booking> findByBookingCode(String bookingCode);
    List<Booking> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<Booking> findByShowtimeIdAndStatusIn(Long showtimeId, List<String> statuses);
    List<Booking> findByStatusInAndExpiresAtBefore(List<String> statuses, LocalDateTime dateTime);
    List<Booking> findByCreatedByStaffIdAndCreatedAtBetweenOrderByCreatedAtDesc(Long staffId, LocalDateTime start, LocalDateTime end);

    @Query("select b from Booking b join fetch b.showtime s join fetch s.hall h where h.cinemaId = :cinemaId order by b.createdAt desc")
    List<Booking> findByCinemaIdOrderByCreatedAtDesc(@Param("cinemaId") Long cinemaId);

    @Query("select b from Booking b join fetch b.showtime s join fetch s.hall h where b.createdByStaffId = :staffId and b.createdAt between :start and :end order by b.createdAt desc")
    List<Booking> findStaffShiftBookings(@Param("staffId") Long staffId, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);
}
