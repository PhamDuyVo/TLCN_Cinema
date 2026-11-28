package com.cinema.booking.repository;

import com.cinema.booking.entity.Banner;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface BannerRepository extends JpaRepository<Banner, Long> {
    List<Banner> findByStatusOrderByDisplayOrderAscIdAsc(String status);
    List<Banner> findAllByOrderByDisplayOrderAscIdAsc();
}
