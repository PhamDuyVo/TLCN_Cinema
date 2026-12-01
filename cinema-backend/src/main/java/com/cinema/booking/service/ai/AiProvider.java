package com.cinema.booking.service.ai;

import com.cinema.booking.dto.AiChatDtos.ChatAction;
import com.cinema.booking.dto.AiChatDtos.ChatCard;
import com.cinema.booking.dto.AiChatDtos.ChatPageContext;
import com.cinema.booking.entity.AIChatLog;
import lombok.Builder;

import java.util.List;
import java.util.Map;

public interface AiProvider {

    String providerName();

    AiProviderResult generate(AiProviderInput input);

    @Builder
    record AiProviderInput(
            String userMessage,
            String sessionId,
            Long userId,
            boolean authenticated,
            ChatPageContext pageContext,
            List<AIChatLog> recentHistory
    ) {}

    @Builder
    record AiProviderResult(
            String reply,
            String intent,
            Map<String, Object> detectedEntities,
            List<ChatCard> cards,
            List<ChatAction> actions,
            List<String> quickReplies
    ) {}
}
