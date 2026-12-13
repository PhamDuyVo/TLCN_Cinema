package com.cinema.booking.repository;

import com.cinema.booking.entity.CinemaComboAvailability;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CinemaComboAvailabilityRepository extends JpaRepository<CinemaComboAvailability, Long> {
    Optional<CinemaComboAvailability> findByCinemaIdAndComboId(Long cinemaId, Long comboId);
    List<CinemaComboAvailability> findByCinemaId(Long cinemaId);
    void deleteByComboId(Long comboId);
}
