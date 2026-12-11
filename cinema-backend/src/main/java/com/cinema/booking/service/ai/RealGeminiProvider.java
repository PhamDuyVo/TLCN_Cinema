package com.cinema.booking.service.ai;

import com.cinema.booking.dto.AiChatDtos.ChatAction;
import com.cinema.booking.dto.AiChatDtos.ChatCard;
import com.cinema.booking.dto.MovieDtos.MovieDetailDto;
import com.cinema.booking.entity.AIChatLog;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.*;

@Component
@Slf4j
@RequiredArgsConstructor
public class RealGeminiProvider implements AiProvider {

    private final AiCinemaToolService tools;
    private final ObjectMapper objectMapper;

    @Value("${app.ai.gemini.api-key:}")
    private String apiKey;

    @Value("${app.ai.gemini.model:gemini-3.5-flash-lite}")
    private String model;

    @Value("${app.ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}")
    private String baseUrl;

    @Value("${app.ai.gemini.timeout-ms:15000}")
    private int timeoutMs;

    @Override
    public String providerName() {
        return "gemini";
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    @Override
    public AiProviderResult generate(AiProviderInput input) {
        if (!isConfigured()) {
            throw new IllegalStateException("Gemini API key is not configured");
        }

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(timeoutMs);
        factory.setReadTimeout(timeoutMs);
        RestClient restClient = RestClient.builder().requestFactory(factory).build();

        String snapshot = tools.buildCinemaSnapshotText(input.authenticated() ? input.userId() : null);
        String systemPrompt = """
                Bạn là Trợ lý AI UTE Cinema hỗ trợ khách hàng đặt vé xem phim bằng tiếng Việt thân thiện, ngắn gọn.
                Chỉ sử dụng dữ liệu thực tế từ hệ thống bên dưới, không bịa ID phim, ID suất chiếu hay mã khuyến mãi.
                Hãy trả về JSON hợp lệ với cấu trúc:
                {
                  "reply": "Câu trả lời ngắn gọn bằng tiếng Việt",
                  "intent": "MOVIE_RECOMMENDATION | SEARCH_MOVIE | SEARCH_SHOWTIME | CINEMA_INFO | PROMOTIONS | COMBOS | MY_TICKETS | BOOKING_GUIDE | GREETING | FALLBACK",
                  "movieIds": [1, 2],
                  "searchKeyword": "",
                  "quickReplies": ["Phim đang chiếu", "Suất chiếu hôm nay"]
                }

                DỮ LIỆU HỆ THỐNG HIỆN TẠI:
                """ + snapshot;

        List<Map<String, Object>> contents = new ArrayList<>();
        if (input.recentHistory() != null) {
            for (AIChatLog turn : input.recentHistory()) {
                contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", turn.getUserMessage()))));
                contents.add(Map.of("role", "model", "parts", List.of(Map.of("text", turn.getAiResponse()))));
            }
        }
        contents.add(Map.of("role", "user", "parts", List.of(Map.of("text", input.userMessage()))));

        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))),
                "contents", contents,
                "generationConfig", Map.of(
                        "temperature", 0.3,
                        "responseMimeType", "application/json"
                )
        );

        String endpoint = String.format("%s/models/%s:generateContent?key=%s",
                baseUrl.replaceAll("/$", ""), model, apiKey.trim());

        String rawResponse = restClient.post()
                .uri(endpoint)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);

        return parseGeminiResponse(rawResponse, input.authenticated());
    }

    private AiProviderResult parseGeminiResponse(String rawResponse, boolean authenticated) {
        try {
            JsonNode root = objectMapper.readTree(rawResponse);
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
            if (text.isBlank()) {
                throw new IllegalStateException("Empty Gemini response text");
            }
            JsonNode payload = objectMapper.readTree(text);
            String reply = payload.path("reply").asText("Mình đã tìm thấy thông tin cho bạn.");
            String intent = payload.path("intent").asText("GEMINI_RESPONSE");
            String searchKeyword = payload.path("searchKeyword").asText("");

            List<Long> movieIds = new ArrayList<>();
            if (payload.has("movieIds") && payload.get("movieIds").isArray()) {
                for (JsonNode idNode : payload.get("movieIds")) {
                    if (idNode.isNumber()) movieIds.add(idNode.asLong());
                }
            }

            List<String> quickReplies = payload.has("quickReplies") && payload.get("quickReplies").isArray()
                    ? objectMapper.convertValue(payload.get("quickReplies"), new TypeReference<>() {})
                    : List.of("Phim đang chiếu", "Suất chiếu hôm nay", "Khuyến mãi hot");

            List<ChatCard> cards = new ArrayList<>();
            for (Long movieId : movieIds.stream().limit(4).toList()) {
                MovieDetailDto m = tools.getMovieById(movieId);
                if (m != null) {
                    List<ChatAction> actions = new ArrayList<>();
                    actions.add(ChatAction.builder().type("NAVIGATE").label("Chi tiết").target("/movies/" + m.getId()).build());
                    if (authenticated) {
                        actions.add(ChatAction.builder()
                                .type("ADD_WATCHLIST")
                                .label("Lưu phim")
                                .target(String.valueOf(m.getId()))
                                .payload(Map.of("movieId", m.getId(), "title", m.getTitle()))
                                .build());
                    }
                    cards.add(ChatCard.builder()
                            .kind("MOVIE")
                            .title(m.getTitle())
                            .subtitle(m.getGenres() != null ? String.join(", ", m.getGenres()) : "")
                            .badge(m.getAgeRating() != null ? m.getAgeRating() : "2D")
                            .imageUrl(m.getPosterUrl())
                            .meta(List.of(m.getDurationMinutes() != null ? m.getDurationMinutes() + " phút" : ""))
                            .actions(actions)
                            .build());
                }
            }

            List<ChatAction> actions = new ArrayList<>();
            if (!searchKeyword.isBlank()) {
                actions.add(ChatAction.builder().type("NAVIGATE").label("Tìm trên trang Phim").target("/movies?q=" + searchKeyword).build());
            }

            return AiProviderResult.builder()
                    .reply(reply)
                    .intent(intent)
                    .detectedEntities(Map.of("movieIds", movieIds, "searchKeyword", searchKeyword))
                    .cards(cards)
                    .actions(actions)
                    .quickReplies(quickReplies)
                    .build();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to parse Gemini response", ex);
        }
    }
}
