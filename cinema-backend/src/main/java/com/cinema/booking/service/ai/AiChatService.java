package com.cinema.booking.service.ai;

import com.cinema.booking.dto.AiChatDtos.*;
import com.cinema.booking.entity.AIChatLog;
import com.cinema.booking.repository.AIChatLogRepository;
import com.cinema.booking.service.HoldService;
import com.cinema.booking.service.ai.AiProvider.AiProviderInput;
import com.cinema.booking.service.ai.AiProvider.AiProviderResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@Slf4j
@RequiredArgsConstructor
public class AiChatService {

    private final AIChatLogRepository chatLogRepository;
    private final MockGeminiProvider mockGeminiProvider;
    private final RealGeminiProvider realGeminiProvider;
    private final ObjectMapper objectMapper;

    @Value("${app.ai.provider:mock}")
    private String configuredProvider = "mock";

    @Transactional
    public ChatResponse chat(Long userId, ChatRequest request) {
        String sessionId = normalizeSessionId(request.getSessionId());
        String cleanMessage = request.getMessage().trim();

        List<AIChatLog> recentHistory = List.of();
        if (userId != null) {
            List<AIChatLog> desc = chatLogRepository.findTop30ByUserIdAndSessionIdOrderByCreatedAtDesc(userId, sessionId);
            List<AIChatLog> lastTurns = new ArrayList<>(desc.stream().limit(6).toList());
            Collections.reverse(lastTurns);
            recentHistory = lastTurns;
        }

        AiProviderInput input = AiProviderInput.builder()
                .userMessage(cleanMessage)
                .sessionId(sessionId)
                .userId(userId)
                .authenticated(userId != null)
                .pageContext(request.getContext())
                .recentHistory(recentHistory)
                .build();

        String activeProviderName;
        AiProviderResult result;
        if ("gemini".equalsIgnoreCase(configuredProvider) && realGeminiProvider.isConfigured()) {
            try {
                result = realGeminiProvider.generate(input);
                activeProviderName = realGeminiProvider.providerName();
            } catch (Exception ex) {
                log.warn("Gemini provider failed ({}), falling back to mock-gemini", ex.getMessage());
                result = mockGeminiProvider.generate(input);
                activeProviderName = mockGeminiProvider.providerName();
            }
        } else {
            result = mockGeminiProvider.generate(input);
            activeProviderName = mockGeminiProvider.providerName();
        }

        String safeIntent = truncate(result.intent(), 50);
        String entitiesJson = serializeEntities(result.detectedEntities());

        AIChatLog savedLog = chatLogRepository.save(AIChatLog.builder()
                .userId(userId)
                .sessionId(sessionId)
                .userMessage(cleanMessage)
                .aiResponse(result.reply())
                .intent(safeIntent)
                .detectedEntities(entitiesJson)
                .build());

        return ChatResponse.builder()
                .logId(savedLog.getId())
                .sessionId(sessionId)
                .reply(result.reply())
                .intent(safeIntent)
                .provider(activeProviderName)
                .detectedEntities(result.detectedEntities() != null ? result.detectedEntities() : Map.of())
                .cards(result.cards() != null ? result.cards() : List.of())
                .actions(result.actions() != null ? result.actions() : List.of())
                .quickReplies(result.quickReplies() != null ? result.quickReplies() : List.of())
                .timestamp(savedLog.getCreatedAt() != null ? savedLog.getCreatedAt() : LocalDateTime.now())
                .build();
    }

    @Transactional(readOnly = true)
    public List<ChatHistoryItem> getHistory(Long userId, String sessionId) {
        HoldService.requireUser(userId);
        List<AIChatLog> logs = (sessionId != null && !sessionId.isBlank())
                ? chatLogRepository.findTop30ByUserIdAndSessionIdOrderByCreatedAtDesc(userId, truncate(sessionId.trim(), 100))
                : chatLogRepository.findTop30ByUserIdOrderByCreatedAtDesc(userId);

        List<AIChatLog> chronological = new ArrayList<>(logs);
        Collections.reverse(chronological);

        return chronological.stream()
                .map(entry -> ChatHistoryItem.builder()
                        .id(entry.getId())
                        .sessionId(entry.getSessionId())
                        .userMessage(entry.getUserMessage())
                        .aiResponse(entry.getAiResponse())
                        .intent(entry.getIntent())
                        .createdAt(entry.getCreatedAt())
                        .build())
                .toList();
    }

    @Transactional
    public void clearHistory(Long userId, String sessionId) {
        HoldService.requireUser(userId);
        if (sessionId != null && !sessionId.isBlank()) {
            chatLogRepository.deleteByUserIdAndSessionId(userId, truncate(sessionId.trim(), 100));
        } else {
            chatLogRepository.deleteByUserId(userId);
        }
    }

    private String normalizeSessionId(String sessionId) {
        if (sessionId == null || sessionId.isBlank()) {
            return UUID.randomUUID().toString();
        }
        return truncate(sessionId.trim(), 100);
    }

    private String serializeEntities(Map<String, Object> entities) {
        if (entities == null || entities.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(entities);
        } catch (Exception ex) {
            return null;
        }
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
