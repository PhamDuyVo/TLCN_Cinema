package com.cinema.booking.service;

import com.cinema.booking.dto.AuthDtos.AuthResponse;
import com.cinema.booking.dto.MyCinemaDtos.*;
import com.cinema.booking.entity.SecurityChallenge;
import com.cinema.booking.entity.User;
import com.cinema.booking.entity.UserSession;
import com.cinema.booking.repository.SecurityChallengeRepository;
import com.cinema.booking.repository.UserRepository;
import com.cinema.booking.repository.UserSessionRepository;
import com.cinema.booking.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;

@Service
@Slf4j
@RequiredArgsConstructor
public class AccountSecurityService {

    private static final int OTP_EXPIRY_MINUTES = 5;
    private static final int RESEND_COOLDOWN_SECONDS = 60;
    private static final int MAX_ATTEMPTS = 5;
    private static final int MAX_REQUESTS_PER_15_MIN = 5;

    private final UserRepository userRepository;
    private final SecurityChallengeRepository challengeRepository;
    private final UserSessionRepository sessionRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JwtTokenProvider tokenProvider;
    private final AuthService authService;

    @Value("${app.jwt.secret}")
    private String hmacSecret;

    @Transactional
    public PasswordOtpChallengeResponse requestPasswordOtp(Long userId, PasswordOtpRequest request) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        boolean hasLocalPw = user.getHasLocalPassword() != null
                ? user.getHasLocalPassword()
                : !"GOOGLE".equalsIgnoreCase(user.getAuthProvider());

        String purpose = hasLocalPw ? "PASSWORD_CHANGE" : "SET_PASSWORD";
        if (hasLocalPw) {
            if (request == null || request.getCurrentPassword() == null || request.getCurrentPassword().isBlank()) {
                throw new IllegalArgumentException("Vui lòng nhập mật khẩu hiện tại.");
            }
            if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
                throw new IllegalArgumentException("Mật khẩu hiện tại không chính xác.");
            }
        }

        LocalDateTime now = LocalDateTime.now();
        long recentCount = challengeRepository.countByUserIdAndCreatedAtAfter(userId, now.minusMinutes(15));
        if (recentCount >= MAX_REQUESTS_PER_15_MIN) {
            throw new IllegalArgumentException("Bạn đã yêu cầu mã OTP quá nhiều lần. Vui lòng thử lại sau 15 phút.");
        }

        challengeRepository.findTopByUserIdAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(userId, purpose)
                .ifPresent(existing -> {
                    if (existing.getResendAvailableAt().isAfter(now)) {
                        long waitSeconds = java.time.Duration.between(now, existing.getResendAvailableAt()).getSeconds() + 1;
                        throw new IllegalArgumentException("Vui lòng đợi " + waitSeconds + " giây trước khi yêu cầu mã OTP mới.");
                    }
                    existing.setConsumedAt(now);
                    challengeRepository.save(existing);
                });

        String otp = String.valueOf(100000 + new SecureRandom().nextInt(900000));
        SecurityChallenge challenge = SecurityChallenge.builder()
                .userId(userId)
                .email(user.getEmail())
                .purpose(purpose)
                .otpHash(hashOtp(userId, purpose, otp))
                .expiresAt(now.plusMinutes(OTP_EXPIRY_MINUTES))
                .resendAvailableAt(now.plusSeconds(RESEND_COOLDOWN_SECONDS))
                .attemptCount(0)
                .build();
        challengeRepository.save(challenge);

        String purposeLabel = hasLocalPw ? "Đổi mật khẩu tài khoản" : "Thiết lập mật khẩu đăng nhập";
        emailService.sendSecurityOtpEmail(user.getEmail(), user.getFullName(), otp, purposeLabel);

        return PasswordOtpChallengeResponse.builder()
                .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                .cooldownSeconds(RESEND_COOLDOWN_SECONDS)
                .maskedEmail(maskEmail(user.getEmail()))
                .purpose(purpose)
                .build();
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public AuthResponse confirmPasswordWithOtp(Long userId, PasswordOtpConfirmRequest request, String currentSid) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        boolean hasLocalPw = user.getHasLocalPassword() != null
                ? user.getHasLocalPassword()
                : !"GOOGLE".equalsIgnoreCase(user.getAuthProvider());
        String purpose = hasLocalPw ? "PASSWORD_CHANGE" : "SET_PASSWORD";

        validateNewPasswordStrength(request.getNewPassword());
        if (hasLocalPw && passwordEncoder.matches(request.getNewPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Mật khẩu mới không được trùng với mật khẩu hiện tại.");
        }

        SecurityChallenge challenge = challengeRepository
                .findTopByUserIdAndPurposeAndConsumedAtIsNullOrderByCreatedAtDesc(userId, purpose)
                .orElseThrow(() -> new IllegalArgumentException("Chưa có yêu cầu OTP hợp lệ hoặc mã đã hết hạn."));

        LocalDateTime now = LocalDateTime.now();
        if (challenge.getExpiresAt().isBefore(now)) {
            challenge.setConsumedAt(now);
            challengeRepository.save(challenge);
            throw new IllegalArgumentException("Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.");
        }

        if (challenge.getAttemptCount() >= MAX_ATTEMPTS) {
            challenge.setConsumedAt(now);
            challengeRepository.save(challenge);
            throw new IllegalArgumentException("Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.");
        }

        String expectedHash = hashOtp(userId, purpose, request.getOtpCode().trim());
        boolean matched = MessageDigest.isEqual(
                expectedHash.getBytes(StandardCharsets.UTF_8),
                challenge.getOtpHash().getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            int nextAttempts = challenge.getAttemptCount() + 1;
            challenge.setAttemptCount(nextAttempts);
            if (nextAttempts >= MAX_ATTEMPTS) {
                challenge.setConsumedAt(now);
            }
            challengeRepository.save(challenge);
            int remaining = MAX_ATTEMPTS - nextAttempts;
            throw new IllegalArgumentException(
                    remaining > 0
                            ? "Mã OTP không chính xác. Bạn còn " + remaining + " lần thử."
                            : "Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới."
            );
        }

        challenge.setConsumedAt(now);
        challengeRepository.save(challenge);

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setHasLocalPassword(true);
        user.setPasswordChangedAt(now);

        int nextTv = (user.getTokenVersion() != null ? user.getTokenVersion() : 1) + 1;
        if (request.isRevokeOtherSessions()) {
            user.setTokenVersion(nextTv);
            revokeOtherSessionsInternal(userId, currentSid, now);
        }
        user = userRepository.save(user);

        emailService.sendSecurityAlertEmail(
                user.getEmail(),
                user.getFullName(),
                hasLocalPw
                        ? "Đổi mật khẩu thành công qua xác thực OTP"
                        : "Thiết lập mật khẩu đăng nhập cục bộ thành công"
        );

        String accessToken = tokenProvider.generateAccessToken(user.getEmail(), user.getRole().name(), user.getTokenVersion(), currentSid);
        String refreshToken = tokenProvider.generateRefreshToken(user.getEmail(), user.getTokenVersion(), currentSid);
        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .user(authService.mapToUserDto(user))
                .build();
    }

    @Transactional(readOnly = true)
    public List<UserSessionDto> listActiveSessions(Long userId, String currentSid) {
        HoldService.requireUser(userId);
        return sessionRepository.findByUserIdAndRevokedAtIsNullAndExpiresAtAfterOrderByLastSeenAtDesc(userId, LocalDateTime.now())
                .stream()
                .map(s -> UserSessionDto.builder()
                        .id(s.getId())
                        .deviceLabel(s.getDeviceLabel())
                        .ipAddress(maskIp(s.getIpAddress()))
                        .createdAt(s.getCreatedAt())
                        .lastSeenAt(s.getLastSeenAt())
                        .expiresAt(s.getExpiresAt())
                        .current(Objects.equals(s.getId(), currentSid))
                        .build())
                .toList();
    }

    @Transactional
    public void revokeSession(Long userId, String sessionId, String currentSid) {
        HoldService.requireUser(userId);
        if (Objects.equals(sessionId, currentSid)) {
            throw new IllegalArgumentException("Không thể thu hồi phiên hiện tại từ đây. Vui lòng dùng nút Đăng xuất.");
        }
        UserSession session = sessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiên đăng nhập."));
        if (session.getRevokedAt() == null) {
            session.setRevokedAt(LocalDateTime.now());
            sessionRepository.save(session);
        }
    }

    @Transactional
    public AuthResponse revokeAllOtherSessions(Long userId, String currentSid) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        LocalDateTime now = LocalDateTime.now();
        revokeOtherSessionsInternal(userId, currentSid, now);

        int nextTv = (user.getTokenVersion() != null ? user.getTokenVersion() : 1) + 1;
        user.setTokenVersion(nextTv);
        user = userRepository.save(user);

        emailService.sendSecurityAlertEmail(user.getEmail(), user.getFullName(), "Đăng xuất khỏi tất cả các thiết bị khác");

        String accessToken = tokenProvider.generateAccessToken(user.getEmail(), user.getRole().name(), nextTv, currentSid);
        String refreshToken = tokenProvider.generateRefreshToken(user.getEmail(), nextTv, currentSid);
        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .user(authService.mapToUserDto(user))
                .build();
    }

    private void revokeOtherSessionsInternal(Long userId, String currentSid, LocalDateTime now) {
        List<UserSession> active = sessionRepository.findByUserIdAndRevokedAtIsNull(userId);
        for (UserSession s : active) {
            if (!Objects.equals(s.getId(), currentSid)) {
                s.setRevokedAt(now);
            }
        }
        sessionRepository.saveAll(active);
    }

    private void validateNewPasswordStrength(String pw) {
        if (pw == null || pw.length() < 8) {
            throw new IllegalArgumentException("Mật khẩu mới phải có ít nhất 8 ký tự.");
        }
        boolean hasLetter = pw.chars().anyMatch(Character::isLetter);
        boolean hasDigit = pw.chars().anyMatch(Character::isDigit);
        if (!hasLetter || !hasDigit) {
            throw new IllegalArgumentException("Mật khẩu mới cần chứa cả chữ cái và chữ số.");
        }
    }

    private String hashOtp(Long userId, String purpose, String otp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal((userId + ":" + purpose + ":" + otp).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Không thể xử lý mã xác thực bảo mật.");
        }
    }

    private String maskEmail(String email) {
        if (email == null || !email.contains("@")) return "***";
        String[] parts = email.split("@", 2);
        String local = parts[0];
        String visible = local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2);
        return visible + "***@" + parts[1];
    }

    private String maskIp(String ip) {
        if (ip == null || ip.isBlank()) return "Không xác định";
        if (ip.contains(".")) {
            String[] segs = ip.split("\\.");
            if (segs.length == 4) return segs[0] + "." + segs[1] + ".*.*";
        }
        return ip.length() > 12 ? ip.substring(0, 8) + "***" : ip;
    }

    private User getUserOrThrow(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản."));
    }
}
