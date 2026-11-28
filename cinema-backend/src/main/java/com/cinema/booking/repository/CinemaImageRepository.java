package com.cinema.booking.repository;

import com.cinema.booking.entity.CinemaImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CinemaImageRepository extends JpaRepository<CinemaImage, Long> {
    List<CinemaImage> findByCinemaIdOrderByDisplayOrderAscIdAsc(Long cinemaId);
    Optional<CinemaImage> findByIdAndCinemaId(Long id, Long cinemaId);
    void deleteByCinemaId(Long cinemaId);
}
