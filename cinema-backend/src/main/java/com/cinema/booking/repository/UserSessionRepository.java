package com.cinema.booking.repository;

import com.cinema.booking.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSession, String> {
    List<UserSession> findByUserIdAndRevokedAtIsNullAndExpiresAtAfterOrderByLastSeenAtDesc(Long userId, LocalDateTime now);
    List<UserSession> findByUserIdAndRevokedAtIsNull(Long userId);
    Optional<UserSession> findByIdAndUserId(String id, Long userId);
}
