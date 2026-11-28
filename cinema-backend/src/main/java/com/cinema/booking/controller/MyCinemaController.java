package com.cinema.booking.controller;

import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.dto.AuthDtos.AuthResponse;
import com.cinema.booking.dto.AuthDtos.UserDto;
import com.cinema.booking.dto.MyCinemaDtos.*;
import com.cinema.booking.security.JwtTokenProvider;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.AccountSecurityService;
import com.cinema.booking.service.MyCinemaService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/my-cinema")
@RequiredArgsConstructor
public class MyCinemaController {

    private final MyCinemaService myCinemaService;
    private final AccountSecurityService accountSecurityService;
    private final JwtTokenProvider tokenProvider;

    @GetMapping("/overview")
    public ResponseEntity<ApiResponse<OverviewResponse>> getOverview(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(myCinemaService.getOverview(principal.getId())));
    }

    @GetMapping("/tickets")
    public ResponseEntity<ApiResponse<List<TicketWalletBookingDto>>> getTickets(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(myCinemaService.getTicketWallet(principal.getId())));
    }

    @GetMapping("/passport")
    public ResponseEntity<ApiResponse<PassportResponse>> getPassport(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(myCinemaService.getPassport(principal.getId())));
    }

    @GetMapping("/recap")
    public ResponseEntity<ApiResponse<RecapResponse>> getRecap(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(myCinemaService.getRecap(principal.getId())));
    }

    @PostMapping(value = "/avatar/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<UserDto>> uploadAvatar(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestPart("file") MultipartFile file
    ) {
        UserDto updated = myCinemaService.uploadAvatar(principal.getId(), file);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật ảnh đại diện thành công.", updated));
    }

    @DeleteMapping("/avatar")
    public ResponseEntity<ApiResponse<UserDto>> deleteAvatar(@AuthenticationPrincipal UserPrincipal principal) {
        UserDto updated = myCinemaService.deleteAvatar(principal.getId());
        return ResponseEntity.ok(ApiResponse.success("Đã gỡ ảnh đại diện.", updated));
    }

    @PostMapping("/security/password/request-otp")
    public ResponseEntity<ApiResponse<PasswordOtpChallengeResponse>> requestPasswordOtp(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) PasswordOtpRequest request
    ) {
        PasswordOtpChallengeResponse res = accountSecurityService.requestPasswordOtp(principal.getId(), request);
        return ResponseEntity.ok(ApiResponse.success("Mã xác thực OTP đã được gửi đến email của bạn.", res));
    }

    @PostMapping("/security/password/confirm")
    public ResponseEntity<ApiResponse<AuthResponse>> confirmPasswordWithOtp(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody PasswordOtpConfirmRequest request,
            HttpServletRequest httpRequest
    ) {
        AuthResponse res = accountSecurityService.confirmPasswordWithOtp(
                principal.getId(),
                request,
                extractSessionId(httpRequest)
        );
        return ResponseEntity.ok(ApiResponse.success("Cập nhật mật khẩu thành công.", res));
    }

    @GetMapping("/security/sessions")
    public ResponseEntity<ApiResponse<List<UserSessionDto>>> listSessions(
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                accountSecurityService.listActiveSessions(principal.getId(), extractSessionId(httpRequest))
        ));
    }

    @DeleteMapping("/security/sessions/{sessionId}")
    public ResponseEntity<ApiResponse<String>> revokeSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String sessionId,
            HttpServletRequest httpRequest
    ) {
        accountSecurityService.revokeSession(principal.getId(), sessionId, extractSessionId(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Đã thu hồi phiên đăng nhập."));
    }

    @PostMapping("/security/sessions/revoke-others")
    public ResponseEntity<ApiResponse<AuthResponse>> revokeOtherSessions(
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        AuthResponse res = accountSecurityService.revokeAllOtherSessions(principal.getId(), extractSessionId(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Đã đăng xuất khỏi tất cả các thiết bị khác.", res));
    }

    private String extractSessionId(HttpServletRequest request) {
        String bearer = request.getHeader("Authorization");
        if (bearer != null && bearer.startsWith("Bearer ")) {
            String token = bearer.substring(7);
            if (tokenProvider.validateToken(token)) {
                return tokenProvider.getSessionIdFromToken(token);
            }
        }
        return null;
    }
}
