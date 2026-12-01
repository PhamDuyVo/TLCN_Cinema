package com.cinema.booking.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public class AiChatDtos {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatPageContext {
        private String currentPath;
        private Long currentMovieId;
        private Long currentCinemaId;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatRequest {
        @NotBlank(message = "Nội dung tin nhắn không được để trống.")
        @Size(max = 1000, message = "Tin nhắn tối đa 1000 ký tự.")
        private String message;

        @Size(max = 100, message = "Session ID tối đa 100 ký tự.")
        private String sessionId;

        private ChatPageContext context;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatAction {
        private String type; // NAVIGATE, BOOK_SHOWTIME, ADD_WATCHLIST, OPEN_TRAILER, COPY_VOUCHER, SEND_PROMPT
        private String label;
        private String target;
        private Map<String, Object> payload;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatCard {
        private String kind; // MOVIE, SHOWTIME, CINEMA, PROMOTION, COMBO, BOOKING
        private String title;
        private String subtitle;
        private String badge;
        private String imageUrl;
        private List<String> meta;
        private List<ChatAction> actions;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatResponse {
        private Long logId;
        private String sessionId;
        private String reply;
        private String intent;
        private String provider;
        private Map<String, Object> detectedEntities;
        private List<ChatCard> cards;
        private List<ChatAction> actions;
        private List<String> quickReplies;
        private LocalDateTime timestamp;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChatHistoryItem {
        private Long id;
        private String sessionId;
        private String userMessage;
        private String aiResponse;
        private String intent;
        private LocalDateTime createdAt;
    }
}
