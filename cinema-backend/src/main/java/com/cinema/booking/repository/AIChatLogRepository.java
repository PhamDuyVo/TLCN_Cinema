package com.cinema.booking.repository;

import com.cinema.booking.entity.AIChatLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AIChatLogRepository extends JpaRepository<AIChatLog, Long> {
    List<AIChatLog> findTop30ByUserIdOrderByCreatedAtDesc(Long userId);
    List<AIChatLog> findTop30ByUserIdAndSessionIdOrderByCreatedAtDesc(Long userId, String sessionId);
    void deleteByUserId(Long userId);
    void deleteByUserIdAndSessionId(Long userId, String sessionId);
}
