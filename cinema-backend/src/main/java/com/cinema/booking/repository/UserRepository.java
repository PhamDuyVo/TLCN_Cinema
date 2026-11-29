package com.cinema.booking.repository;

import com.cinema.booking.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    Optional<User> findByPhone(String phone);
    Optional<User> findByMemberCode(String memberCode);
    boolean existsByEmail(String email);
    boolean existsByPhone(String phone);
}
