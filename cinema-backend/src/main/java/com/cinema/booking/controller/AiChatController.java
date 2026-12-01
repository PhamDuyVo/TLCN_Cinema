package com.cinema.booking.controller;

import com.cinema.booking.dto.AiChatDtos.ChatHistoryItem;
import com.cinema.booking.dto.AiChatDtos.ChatRequest;
import com.cinema.booking.dto.AiChatDtos.ChatResponse;
import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.ai.AiChatService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/ai")
@RequiredArgsConstructor
public class AiChatController {

    private final AiChatService aiChatService;

    @PostMapping("/chat")
    public ResponseEntity<ApiResponse<ChatResponse>> chat(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ChatRequest request
    ) {
        if (principal != null && !isCustomer(principal)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(ApiResponse.error("Chatbot chỉ hỗ trợ tài khoản khách hàng."));
        }
        Long userId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(ApiResponse.success(aiChatService.chat(userId, request)));
    }

    @GetMapping("/history")
    public ResponseEntity<ApiResponse<List<ChatHistoryItem>>> getHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String sessionId
    ) {
        return ResponseEntity.ok(ApiResponse.success(aiChatService.getHistory(principal.getId(), sessionId)));
    }

    @DeleteMapping("/history")
    public ResponseEntity<ApiResponse<Void>> clearHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String sessionId
    ) {
        aiChatService.clearHistory(principal.getId(), sessionId);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa lịch sử trò chuyện.", null));
    }

    private static boolean isCustomer(UserPrincipal principal) {
        return principal.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch("ROLE_CUSTOMER"::equals);
    }
}
