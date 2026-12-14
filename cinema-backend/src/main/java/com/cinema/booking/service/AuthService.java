package com.cinema.booking.service;

import com.cinema.booking.dto.AuthDtos.*;
import com.cinema.booking.entity.PasswordReset;
import com.cinema.booking.entity.User;
import com.cinema.booking.repository.PasswordResetRepository;
import com.cinema.booking.repository.UserRepository;
import com.cinema.booking.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;

@Service
@Slf4j
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordResetRepository passwordResetRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final EmailService emailService;
    private final com.cinema.booking.security.GoogleTokenVerifier googleTokenVerifier;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private MediaAssetService mediaAssetService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.cinema.booking.repository.UserSessionRepository userSessionRepository;

    private String generateOtp() {
        SecureRandom random = new SecureRandom();
        int num = 100000 + random.nextInt(900000);
        return String.valueOf(num);
    }

    @Transactional
    public void registerInit(RegisterRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim() : "";
        String phone = request.getPhone() != null ? request.getPhone().trim() : "";
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalArgumentException("Email không đúng định dạng.");
        }
        if (!phone.matches("^0\\d{9}$")) {
            throw new IllegalArgumentException("Số điện thoại không hợp lệ (cần đúng 10 chữ số, bắt đầu bằng 0).");
        }
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Email này đã được sử dụng, vui lòng chọn email khác.");
        }

        String otp = generateOtp();
        PasswordReset pr = PasswordReset.builder()
                .email(request.getEmail())
                .otpCode(otp)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .isUsed(false)
                .attemptCount(0)
                .build();
        passwordResetRepository.save(pr);

        emailService.sendOtpEmail(request.getEmail(), otp, "Đăng ký tài khoản");
    }

    @Transactional
    public AuthResponse verifyRegistrationOtp(RegisterRequest request, String otpCode) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email này đã được đăng ký.");
        }

        PasswordReset pr = passwordResetRepository.findTopByEmailAndOtpCodeAndIsUsedFalseOrderByCreatedAtDesc(request.getEmail(), otpCode)
                .orElseThrow(() -> new IllegalArgumentException("Mã OTP không chính xác hoặc đã hết hạn."));

        if (pr.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("Mã OTP đã hết thời hạn 5 phút. Vui lòng yêu cầu mã mới.");
        }

        pr.setIsUsed(true);
        passwordResetRepository.save(pr);

        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .phone(request.getPhone())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(User.UserRole.CUSTOMER)
                .status(User.UserStatus.ACTIVE)
                .build();
        user = userRepository.save(user);

        return generateAuthResponse(user);
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email đã được đăng ký.");
        }

        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .phone(request.getPhone())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(User.UserRole.CUSTOMER)
                .status(User.UserStatus.ACTIVE)
                .build();
        user = userRepository.save(user);

        return generateAuthResponse(user);
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Email hoặc mật khẩu không chính xác."));

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new org.springframework.security.authentication.BadCredentialsException("Email hoặc mật khẩu không chính xác.");
        }

        if (user.getStatus() == User.UserStatus.LOCKED) {
            throw new IllegalArgumentException("Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.");
        }

        return generateAuthResponse(user);
    }

    @Transactional
    public AuthResponse googleAuth(GoogleAuthRequest request) {
        String verifiedEmail = googleTokenVerifier.verify(request.getToken());

        User user = userRepository.findByEmail(verifiedEmail).orElseGet(() -> {
            User newUser = User.builder()
                    .fullName(request.getName() != null && !request.getName().isBlank() ? request.getName() : "Người dùng Google")
                    .email(verifiedEmail)
                    .passwordHash(passwordEncoder.encode(java.util.UUID.randomUUID().toString()))
                    .role(User.UserRole.CUSTOMER)
                    .status(User.UserStatus.ACTIVE)
                    .authProvider("GOOGLE")
                    .hasLocalPassword(false)
                    .avatarUrl(request.getPicture())
                    .tokenVersion(1)
                    .build();
            return userRepository.save(newUser);
        });

        if (user.getStatus() == User.UserStatus.LOCKED) {
            throw new IllegalArgumentException("Tài khoản đã bị tạm khóa.");
        }

        return generateAuthResponse(user);
    }

    public AuthResponse refreshToken(String refreshToken) {
        if (!tokenProvider.validateRefreshToken(refreshToken)) {
            throw new org.springframework.security.authentication.BadCredentialsException("Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        String email = tokenProvider.getEmailFromToken(refreshToken);
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Người dùng không tồn tại."));

        if (user.getStatus() != User.UserStatus.ACTIVE) {
            throw new org.springframework.security.authentication.BadCredentialsException("Account unavailable");
        }
        Integer tv = tokenProvider.getTokenVersionFromToken(refreshToken);
        int currentTv = user.getTokenVersion() != null ? user.getTokenVersion() : 1;
        if (tv != null && !tv.equals(currentTv)) {
            throw new org.springframework.security.authentication.BadCredentialsException("Phiên đăng nhập đã bị thu hồi.");
        }
        String sid = tokenProvider.getSessionIdFromToken(refreshToken);
        if (sid != null && userSessionRepository != null) {
            var sessionOpt = userSessionRepository.findByIdAndUserId(sid, user.getId());
            if (sessionOpt.isPresent()) {
                var session = sessionOpt.get();
                if (session.getRevokedAt() != null) {
                    throw new org.springframework.security.authentication.BadCredentialsException("Phiên đăng nhập đã bị thu hồi.");
                }
                session.setLastSeenAt(LocalDateTime.now());
                userSessionRepository.save(session);
            }
        }
        String newAccessToken = tokenProvider.generateAccessToken(user.getEmail(), user.getRole().name(), currentTv, sid);
        return AuthResponse.builder()
                .accessToken(newAccessToken)
                .refreshToken(refreshToken)
                .user(mapToUserDto(user))
                .build();
    }

    @Transactional
    public void forgotPassword(ForgotPasswordRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Email không tồn tại trong hệ thống."));

        String otp = generateOtp();
        PasswordReset pr = PasswordReset.builder()
                .email(user.getEmail())
                .otpCode(otp)
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .isUsed(false)
                .build();
        passwordResetRepository.save(pr);

        emailService.sendOtpEmail(user.getEmail(), otp, "Khôi phục mật khẩu");
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        PasswordReset pr = passwordResetRepository.findTopByEmailAndOtpCodeAndIsUsedFalseOrderByCreatedAtDesc(request.getEmail(), request.getOtpCode())
                .orElseThrow(() -> new IllegalArgumentException("Mã OTP không hợp lệ."));

        if (pr.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("Mã OTP đã hết hạn.");
        }

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Người dùng không tồn tại."));

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setHasLocalPassword(true);
        user.setPasswordChangedAt(LocalDateTime.now());
        user.setTokenVersion((user.getTokenVersion() != null ? user.getTokenVersion() : 1) + 1);
        userRepository.save(user);

        pr.setIsUsed(true);
        passwordResetRepository.save(pr);
        emailService.sendSecurityAlertEmail(user.getEmail(), user.getFullName(), "Đặt lại mật khẩu bằng mã OTP khôi phục");
    }

    public UserDto getMe(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy người dùng."));
        return mapToUserDto(user);
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy người dùng."));

        if (!passwordEncoder.matches(request.getOldPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Mật khẩu hiện tại không chính xác.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }

    @Transactional
    public UserDto updateProfile(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy người dùng."));

        user.setFullName(request.getFullName());
        if (request.getPhone() != null) {
            user.setPhone(request.getPhone());
        }
        user = userRepository.save(user);
        return mapToUserDto(user);
    }

    private AuthResponse generateAuthResponse(User user) {
        int tv = user.getTokenVersion() != null ? user.getTokenVersion() : 1;
        String sessionId = createSessionIfSupported(user);
        String accessToken = (sessionId == null && tv == 1)
                ? tokenProvider.generateAccessToken(user.getEmail(), user.getRole().name())
                : tokenProvider.generateAccessToken(user.getEmail(), user.getRole().name(), tv, sessionId);
        String refreshToken = (sessionId == null && tv == 1)
                ? tokenProvider.generateRefreshToken(user.getEmail())
                : tokenProvider.generateRefreshToken(user.getEmail(), tv, sessionId);

        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .user(mapToUserDto(user))
                .build();
    }

    private String createSessionIfSupported(User user) {
        if (userSessionRepository == null || user.getId() == null) {
            return null;
        }
        try {
            String userAgent = "Trình duyệt Web";
            String ip = "Không xác định";
            var attrs = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
            if (attrs instanceof org.springframework.web.context.request.ServletRequestAttributes sra) {
                var req = sra.getRequest();
                String ua = req.getHeader("User-Agent");
                if (ua != null && !ua.isBlank()) {
                    userAgent = ua.length() > 290 ? ua.substring(0, 290) : ua;
                }
                String forwarded = req.getHeader("X-Forwarded-For");
                String rawIp = (forwarded != null && !forwarded.isBlank()) ? forwarded.split(",")[0].trim() : req.getRemoteAddr();
                if (rawIp != null && !rawIp.isBlank()) {
                    ip = rawIp.length() > 60 ? rawIp.substring(0, 60) : rawIp;
                }
            }
            String sid = java.util.UUID.randomUUID().toString();
            com.cinema.booking.entity.UserSession session = com.cinema.booking.entity.UserSession.builder()
                    .id(sid)
                    .userId(user.getId())
                    .deviceLabel(parseDeviceLabel(userAgent))
                    .ipAddress(ip)
                    .userAgent(userAgent)
                    .lastSeenAt(LocalDateTime.now())
                    .expiresAt(LocalDateTime.now().plusDays(7))
                    .build();
            userSessionRepository.save(session);
            return sid;
        } catch (Exception e) {
            log.debug("Could not persist user session: {}", e.getMessage());
            return null;
        }
    }

    private String parseDeviceLabel(String ua) {
        if (ua == null || ua.isBlank()) return "Thiết bị không xác định";
        String browser = ua.contains("Edg") ? "Edge"
                : ua.contains("Chrome") ? "Chrome"
                : ua.contains("Firefox") ? "Firefox"
                : ua.contains("Safari") ? "Safari"
                : "Trình duyệt";
        String os = ua.contains("Windows") ? "Windows"
                : ua.contains("iPhone") || ua.contains("iPad") ? "iOS"
                : ua.contains("Android") ? "Android"
                : ua.contains("Mac OS") ? "macOS"
                : ua.contains("Linux") ? "Linux"
                : "Desktop";
        return browser + " • " + os;
    }

    public UserDto mapToUserDto(User user) {
        String memberCode = user.getMemberCode();
        if ((memberCode == null || memberCode.isBlank()) && user.getId() != null) {
            memberCode = String.format("UTE-CIN-%06d", user.getId() + 100000L);
        }
        String resolvedAvatar = mediaAssetService != null
                ? mediaAssetService.resolveMediaUrl(user.getAvatarAssetId(), user.getAvatarUrl())
                : user.getAvatarUrl();
        boolean hasLocalPw = user.getHasLocalPassword() != null
                ? user.getHasLocalPassword()
                : !"GOOGLE".equalsIgnoreCase(user.getAuthProvider());
        return UserDto.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .phone(user.getPhone())
                .role(user.getRole().name())
                .cinemaId(user.getCinemaId())
                .status(user.getStatus().name())
                .memberCode(memberCode)
                .avatarAssetId(user.getAvatarAssetId())
                .avatarUrl(resolvedAvatar)
                .authProvider(user.getAuthProvider() != null ? user.getAuthProvider() : "LOCAL")
                .hasLocalPassword(hasLocalPw)
                .passwordChangedAt(user.getPasswordChangedAt())
                .createdAt(user.getCreatedAt())
                .build();
    }
}
