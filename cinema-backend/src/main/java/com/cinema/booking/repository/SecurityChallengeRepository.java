package com.cinema.booking.repository;

import com.cinema.booking.entity.SecurityChallenge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface SecurityChallengeRepository extends JpaRepository<SecurityChallenge, Long> {
    Optional<SecurityChallenge> findTopByUserIdAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(Long userId, String purpose);
    long countByUserIdAndCreatedAtAfter(Long userId, LocalDateTime after);
}
