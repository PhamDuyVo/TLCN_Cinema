package com.cinema.booking.service;

import com.cinema.booking.dto.AiChatDtos.*;
import com.cinema.booking.dto.CatalogDtos.*;
import com.cinema.booking.dto.MovieDtos.MovieDetailDto;
import com.cinema.booking.dto.MyCinemaDtos.TicketWalletBookingDto;
import com.cinema.booking.entity.AIChatLog;
import com.cinema.booking.entity.FoodCombo;
import com.cinema.booking.entity.Promotion;
import com.cinema.booking.repository.AIChatLogRepository;
import com.cinema.booking.service.ai.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiChatServiceTest {

    @Mock AIChatLogRepository chatLogRepository;
    @Mock AiCinemaToolService tools;

    private MockGeminiProvider mockGeminiProvider;
    private RealGeminiProvider realGeminiProvider;
    private AiChatService aiChatService;

    @BeforeEach
    void setUp() {
        ObjectMapper objectMapper = new ObjectMapper();
        mockGeminiProvider = new MockGeminiProvider(tools);
        ReflectionTestUtils.setField(mockGeminiProvider, "simulateDelayMs", 0L);

        realGeminiProvider = new RealGeminiProvider(tools, objectMapper);
        ReflectionTestUtils.setField(realGeminiProvider, "apiKey", "");

        aiChatService = new AiChatService(chatLogRepository, mockGeminiProvider, realGeminiProvider, objectMapper);
        ReflectionTestUtils.setField(aiChatService, "configuredProvider", "mock");

        lenient().when(chatLogRepository.save(any(AIChatLog.class))).thenAnswer(inv -> {
            AIChatLog log = inv.getArgument(0);
            log.setId(99L);
            log.setCreatedAt(LocalDateTime.now());
            return log;
        });
    }

    @Test
    void normalizerStripsVietnameseDiacritics() {
        assertEquals("phim hanh dong dang chieu", VietnameseTextNormalizer.normalize("Phim Hành Động Đang Chiếu!"));
        assertEquals("suat chieu hom nay o thu duc", VietnameseTextNormalizer.normalize("  Suất   chiếu hôm nay ở Thủ Đức "));
    }

    @Test
    void searchMoviesMatchesAccentInsensitiveAndSavesLog() {
        MovieDetailDto movie = MovieDetailDto.builder()
                .id(1L)
                .title("Địa Đạo: Mặt Trời Trong Bóng Tối")
                .durationMinutes(128)
                .ageRating("T16")
                .status("now_showing")
                .genres(List.of("Hành động", "Lịch sử"))
                .trailerUrl("https://youtube.com/watch?v=abc12345678")
                .build();

        when(tools.getGenres()).thenReturn(List.of(new GenreDto(1L, "Hành động")));
        when(tools.searchMovies(anyString(), isNull(), eq("Hành động"), isNull())).thenReturn(List.of(movie));

        ChatResponse response = aiChatService.chat(10L, ChatRequest.builder()
                .message("Goi y phim hanh dong hay")
                .sessionId("sess-1")
                .build());

        assertEquals("mock-gemini", response.getProvider());
        assertEquals("SEARCH_MOVIE", response.getIntent());
        assertEquals(1, response.getCards().size());
        assertEquals("MOVIE", response.getCards().get(0).getKind());
        assertTrue(response.getCards().get(0).getActions().stream().anyMatch(a -> "ADD_WATCHLIST".equals(a.getType())));
        verify(chatLogRepository).save(argThat(log ->
                Long.valueOf(10L).equals(log.getUserId())
                        && "sess-1".equals(log.getSessionId())
                        && "SEARCH_MOVIE".equals(log.getIntent())
        ));
    }

    @Test
    void showtimeLookupUsesPageContextMovieIdWhenSayingPhimNay() {
        MovieDetailDto movie = MovieDetailDto.builder()
                .id(7L)
                .title("Lật Mặt 8")
                .status("now_showing")
                .build();
        when(tools.getMoviesByStatus("all")).thenReturn(List.of(movie));
        when(tools.findCinemas("")).thenReturn(List.of());
        when(tools.getMovieById(7L)).thenReturn(movie);
        when(tools.getShowtimesForDate(any(LocalDate.class), eq(7L), isNull())).thenReturn(List.of(
                new CinemaShowtimesDto(2L, "UTE Cinema Thủ Đức", "1 Võ Văn Ngân", "TP.HCM", List.of(
                        new MovieShowtimesDto(7L, "Lật Mặt 8", null, "T13", 120, List.of(
                                new ShowtimeSlotDto(55L, 3L, "Phòng IMAX", "IMAX",
                                        LocalDateTime.now().plusHours(3), LocalDateTime.now().plusHours(5), BigDecimal.valueOf(95000))
                        ))
                ))
        ));

        ChatResponse response = aiChatService.chat(null, ChatRequest.builder()
                .message("Suất chiếu phim này hôm nay?")
                .context(ChatPageContext.builder().currentPath("/movies/7").currentMovieId(7L).build())
                .build());

        assertEquals("SEARCH_SHOWTIME", response.getIntent());
        assertEquals(1, response.getCards().size());
        assertEquals("SHOWTIME", response.getCards().get(0).getKind());
        assertEquals("/booking/55", response.getCards().get(0).getActions().get(0).getTarget());
    }

    @Test
    void promotionsAndCombosReturnInteractiveCards() {
        when(tools.getActivePromotions()).thenReturn(List.of(
                Promotion.builder()
                        .id(1L)
                        .code("UTE20")
                        .description("Giảm 20% cho thành viên")
                        .discountType("percent")
                        .discountValue(BigDecimal.valueOf(20))
                        .build()
        ));

        ChatResponse promoRes = aiChatService.chat(null, ChatRequest.builder().message("Có mã khuyến mãi nào không?").build());
        assertEquals("PROMOTIONS", promoRes.getIntent());
        assertEquals("PROMOTION", promoRes.getCards().get(0).getKind());
        assertEquals("COPY_VOUCHER", promoRes.getCards().get(0).getActions().get(0).getType());

        when(tools.getActiveCombos()).thenReturn(List.of(
                FoodCombo.builder().id(1L).name("Combo Đôi").description("1 bắp lớn + 2 nước").price(BigDecimal.valueOf(119000)).build()
        ));
        ChatResponse comboRes = aiChatService.chat(null, ChatRequest.builder().message("Giá bắp nước combo thế nào?").build());
        assertEquals("COMBOS", comboRes.getIntent());
        assertEquals("COMBO", comboRes.getCards().get(0).getKind());
    }

    @Test
    void myTicketsRequiresAuthForGuestAndWorksForCustomer() {
        ChatResponse guestRes = aiChatService.chat(null, ChatRequest.builder().message("Xem vé của tôi").build());
        assertEquals("MY_TICKETS_AUTH_REQUIRED", guestRes.getIntent());
        assertEquals("/login", guestRes.getActions().get(0).getTarget());

        when(tools.getCustomerBookings(5L)).thenReturn(List.of(
                TicketWalletBookingDto.builder()
                        .id(12L)
                        .bookingCode("BK-2026-01")
                        .movieTitle("Mai")
                        .cinemaName("UTE Cinema Thủ Đức")
                        .showtimeStart(LocalDateTime.now().plusDays(1))
                        .seatNumbers(List.of("E5", "E6"))
                        .finalAmount(BigDecimal.valueOf(180000))
                        .timeBucket("UPCOMING")
                        .status("paid")
                        .build()
        ));

        ChatResponse customerRes = aiChatService.chat(5L, ChatRequest.builder().message("Xem vé của tôi").build());
        assertEquals("MY_TICKETS", customerRes.getIntent());
        assertEquals(1, customerRes.getCards().size());
        assertEquals("BOOKING", customerRes.getCards().get(0).getKind());
    }

    @Test
    void geminiModeFallsBackToMockWhenApiKeyMissing() {
        ReflectionTestUtils.setField(aiChatService, "configuredProvider", "gemini");
        ChatResponse res = aiChatService.chat(null, ChatRequest.builder().message("Xin chào").build());
        assertEquals("mock-gemini", res.getProvider());
        assertEquals("GREETING", res.getIntent());
    }

    @Test
    void historyIsReturnedInChronologicalOrderAndCanBeCleared() {
        AIChatLog older = AIChatLog.builder().id(1L).sessionId("s1").userMessage("Hi").aiResponse("Chào").intent("GREETING").createdAt(LocalDateTime.now().minusMinutes(5)).build();
        AIChatLog newer = AIChatLog.builder().id(2L).sessionId("s1").userMessage("Phim").aiResponse("Đây").intent("SEARCH_MOVIE").createdAt(LocalDateTime.now()).build();
        when(chatLogRepository.findTop30ByUserIdAndSessionIdOrderByCreatedAtDesc(5L, "s1")).thenReturn(List.of(newer, older));

        List<ChatHistoryItem> history = aiChatService.getHistory(5L, "s1");
        assertEquals(2, history.size());
        assertEquals(1L, history.get(0).getId());
        assertEquals(2L, history.get(1).getId());

        aiChatService.clearHistory(5L, "s1");
        verify(chatLogRepository).deleteByUserIdAndSessionId(5L, "s1");
    }
}
