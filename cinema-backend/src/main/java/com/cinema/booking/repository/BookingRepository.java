package com.cinema.booking.repository;

import com.cinema.booking.entity.Booking;
import com.cinema.booking.entity.BookingCombo;
import com.cinema.booking.entity.Ticket;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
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

    @Query("select t.booking.id, t from Ticket t left join fetch t.seat where t.booking.id in :bookingIds")
    List<Object[]> findTicketsGroupedByBookingIds(@Param("bookingIds") Collection<Long> bookingIds);

    @Query("select bc.booking.id, bc from BookingCombo bc left join fetch bc.combo where bc.booking.id in :bookingIds")
    List<Object[]> findCombosGroupedByBookingIds(@Param("bookingIds") Collection<Long> bookingIds);
}
