package com.cinema.booking.service.ai;

import com.cinema.booking.dto.AiChatDtos.ChatAction;
import com.cinema.booking.dto.AiChatDtos.ChatCard;
import com.cinema.booking.dto.AiChatDtos.ChatPageContext;
import com.cinema.booking.dto.CatalogDtos.*;
import com.cinema.booking.dto.MovieDtos.MovieDetailDto;
import com.cinema.booking.dto.MyCinemaDtos.TicketWalletBookingDto;
import com.cinema.booking.dto.MyCinemaDtos.WatchlistMovieDto;
import com.cinema.booking.entity.FoodCombo;
import com.cinema.booking.entity.Promotion;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class MockGeminiProvider implements AiProvider {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_VN_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATETIME_VN_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final Pattern DD_MM_PATTERN = Pattern.compile("\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?\\b");
    private static final Pattern ISO_DATE_PATTERN = Pattern.compile("\\b(\\d{4})-(\\d{2})-(\\d{2})\\b");

    private final AiCinemaToolService tools;

    @Value("${app.ai.mock.simulate-delay-ms:250}")
    private long simulateDelayMs = 250;

    @Override
    public String providerName() {
        return "mock-gemini";
    }

    @Override
    public AiProviderResult generate(AiProviderInput input) {
        simulateDelayIfConfigured();

        String rawMessage = input.userMessage() != null ? input.userMessage().trim() : "";
        String norm = VietnameseTextNormalizer.normalize(rawMessage);
        ChatPageContext ctx = input.pageContext();

        Map<String, Object> entities = new LinkedHashMap<>();

        if (isGreeting(norm)) {
            return handleGreeting(input.authenticated());
        }

        if (isMyTicketsIntent(norm)) {
            return handleMyTickets(input, entities);
        }

        if (isWatchlistIntent(norm)) {
            return handleWatchlist(input, entities);
        }

        if (isPromotionIntent(norm)) {
            return handlePromotions(entities);
        }

        if (isComboIntent(norm)) {
            return handleCombos(entities);
        }

        if (isBookingGuideIntent(norm)) {
            return handleBookingGuide(entities);
        }

        if (isShowtimeIntent(norm)) {
            return handleShowtimes(norm, ctx, entities);
        }

        if (isCinemaIntent(norm) && !mentionsMovieKeywords(norm)) {
            return handleCinemas(norm, ctx, entities);
        }

        // Check movie search / recommendation / direct title match
        return handleMoviesOrFallback(rawMessage, norm, ctx, input.authenticated(), entities);
    }

    private void simulateDelayIfConfigured() {
        if (simulateDelayMs <= 0) return;
        try {
            Thread.sleep(Math.min(simulateDelayMs, 1500));
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    private boolean isGreeting(String norm) {
        return norm.matches("^(xin chao|chao|hello|hi|hey|alo|chao ban|chao ad|chao bot).*")
                || VietnameseTextNormalizer.containsAny(norm, "ban la ai", "giup duoc gi", "lam duoc gi", "co the lam gi");
    }

    private boolean isMyTicketsIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "ve cua toi", "lich su dat ve", "lich su ve", "ve da dat", "ve sap chieu",
                "ma dat ve", "booking cua toi", "don dat ve", "xem ve", "my ticket", "my booking");
    }

    private boolean isWatchlistIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "phim muon xem", "watchlist", "yeu thich", "phim da luu", "danh sach luu", "tu phim");
    }

    private boolean isPromotionIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "khuyen mai", "uu dai", "voucher", "ma giam gia", "giam gia", "promo", "coupon", "code giam");
    }

    private boolean isComboIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "bap nuoc", "combo", "bong ngo", "nuoc ngot", "do an", "an vat", "bap rang");
    }

    private boolean isBookingGuideIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "cach dat ve", "huong dan dat ve", "dat ve nhu the nao", "lam sao dat ve",
                "thanh toan", "paypal", "huy ve", "doi ve", "hoan tien", "giu ghe", "bao lau", "quy dinh");
    }

    private boolean isShowtimeIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "suat chieu", "lich chieu", "gio chieu", "may gio", "chieu luc", "chieu hom nay",
                "chieu ngay mai", "hom nay chieu", "ngay mai chieu", "cuoi tuan", "toi nay",
                "chon ghe", "showtime");
    }

    private boolean isCinemaIntent(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "rap ", "cum rap", "dia chi", "chi nhanh", "o dau", "phong chieu", "he thong rap", "rap nao", "cinema");
    }

    private boolean mentionsMovieKeywords(String norm) {
        return VietnameseTextNormalizer.containsAny(norm,
                "phim", "dang chieu", "sap chieu", "trailer", "the loai", "dien vien", "dao dien", "movie");
    }

    private AiProviderResult handleGreeting(boolean authenticated) {
        List<String> quickReplies = new ArrayList<>(List.of(
                "Phim đang chiếu",
                "Suất chiếu hôm nay",
                "Khuyến mãi hot",
                "Combo bắp nước"
        ));
        if (authenticated) {
            quickReplies.add("Vé của tôi");
        }
        return AiProviderResult.builder()
                .intent("GREETING")
                .reply("Xin chào! Tôi là **Trợ lý AI UTE Cinema**.\n" +
                        "Tôi có thể giúp bạn tìm phim đang chiếu/sắp chiếu, tra cứu suất chiếu theo rạp và ngày, " +
                        "lấy mã khuyến mãi, xem combo bắp nước hoặc mở nhanh vé của bạn.")
                .detectedEntities(Map.of())
                .cards(List.of())
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Xem tất cả phim").target("/movies").build(),
                        ChatAction.builder().type("NAVIGATE").label("Lịch chiếu").target("/showtimes").build()
                ))
                .quickReplies(quickReplies)
                .build();
    }

    private AiProviderResult handleMyTickets(AiProviderInput input, Map<String, Object> entities) {
        if (!input.authenticated() || input.userId() == null) {
            return AiProviderResult.builder()
                    .intent("MY_TICKETS_AUTH_REQUIRED")
                    .reply("Để xem vé đã đặt và mã QR check-in của bạn, vui lòng đăng nhập tài khoản khách hàng trước nhé.")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Đăng nhập ngay").target("/login").build()
                    ))
                    .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay", "Khuyến mãi hot"))
                    .build();
        }

        List<TicketWalletBookingDto> bookings = tools.getCustomerBookings(input.userId());
        entities.put("totalBookings", bookings.size());
        if (bookings.isEmpty()) {
            return AiProviderResult.builder()
                    .intent("MY_TICKETS")
                    .reply("Bạn chưa có đơn đặt vé nào. Hãy chọn một bộ phim và đặt vé ngay hôm nay!")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Khám phá phim đang chiếu").target("/movies").build(),
                            ChatAction.builder().type("NAVIGATE").label("Xem lịch chiếu").target("/showtimes").build()
                    ))
                    .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay", "Khuyến mãi hot"))
                    .build();
        }

        List<TicketWalletBookingDto> prioritized = new ArrayList<>(bookings);
        prioritized.sort(Comparator.comparingInt((TicketWalletBookingDto b) -> {
            if ("UPCOMING".equalsIgnoreCase(b.getTimeBucket())) return 0;
            if ("PENDING".equalsIgnoreCase(b.getTimeBucket())) return 1;
            if ("COMPLETED".equalsIgnoreCase(b.getTimeBucket())) return 2;
            return 3;
        }));

        List<ChatCard> cards = prioritized.stream().limit(4).map(b -> {
            String timeText = b.getShowtimeStart() != null ? b.getShowtimeStart().format(DATETIME_VN_FMT) : "Chưa rõ giờ";
            String seatsText = (b.getSeatNumbers() != null && !b.getSeatNumbers().isEmpty())
                    ? "Ghế: " + String.join(", ", b.getSeatNumbers())
                    : "Vé điện tử";
            return ChatCard.builder()
                    .kind("BOOKING")
                    .title(b.getMovieTitle() != null ? b.getMovieTitle() : "Đơn đặt vé #" + b.getBookingCode())
                    .subtitle(String.format("%s • %s", safe(b.getCinemaName()), timeText))
                    .badge(bucketLabel(b.getTimeBucket(), b.getStatus()))
                    .imageUrl(b.getMoviePoster())
                    .meta(List.of("Mã: " + safe(b.getBookingCode()), seatsText, formatVnd(b.getFinalAmount())))
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Mở ví vé").target("/my-tickets").build()
                    ))
                    .build();
        }).toList();

        long upcomingCount = bookings.stream().filter(b -> "UPCOMING".equalsIgnoreCase(b.getTimeBucket())).count();
        String reply = upcomingCount > 0
                ? String.format("Bạn hiện có **%d vé sắp chiếu** (tổng %d đơn). Dưới đây là các vé mới nhất của bạn:", upcomingCount, bookings.size())
                : String.format("Bạn có **%d đơn đặt vé** trong lịch sử. Dưới đây là các đơn gần nhất:", bookings.size());

        return AiProviderResult.builder()
                .intent("MY_TICKETS")
                .reply(reply)
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Xem toàn bộ vé").target("/my-tickets").build()
                ))
                .quickReplies(List.of("Phim muốn xem", "Suất chiếu hôm nay", "Khuyến mãi hot"))
                .build();
    }

    private AiProviderResult handleWatchlist(AiProviderInput input, Map<String, Object> entities) {
        if (!input.authenticated() || input.userId() == null) {
            return AiProviderResult.builder()
                    .intent("MY_WATCHLIST_AUTH_REQUIRED")
                    .reply("Bạn cần đăng nhập tài khoản khách hàng để xem danh sách **Phim muốn xem** đã lưu.")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Đăng nhập").target("/login").build()
                    ))
                    .quickReplies(List.of("Phim đang chiếu", "Phim sắp chiếu"))
                    .build();
        }

        List<WatchlistMovieDto> watchlist = tools.getCustomerWatchlist(input.userId());
        entities.put("watchlistCount", watchlist.size());
        if (watchlist.isEmpty()) {
            return AiProviderResult.builder()
                    .intent("MY_WATCHLIST")
                    .reply("Danh sách Phim muốn xem của bạn đang trống. Bạn có thể bấm nút Lưu ngay trên thẻ phim để theo dõi!")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Tìm phim ngay").target("/movies").build()
                    ))
                    .quickReplies(List.of("Phim đang chiếu", "Phim sắp chiếu"))
                    .build();
        }

        List<ChatCard> cards = watchlist.stream().limit(4).map(m -> ChatCard.builder()
                .kind("MOVIE")
                .title(m.getTitle())
                .subtitle(m.getGenres() != null && !m.getGenres().isEmpty() ? String.join(", ", m.getGenres()) : "UTE Cinema")
                .badge(m.getAgeRating() != null ? m.getAgeRating() : statusLabel(m.getStatus()))
                .imageUrl(m.getPosterUrl())
                .meta(List.of(
                        m.getDurationMinutes() != null ? m.getDurationMinutes() + " phút" : "Đang cập nhật",
                        statusLabel(m.getStatus())
                ))
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Chi tiết & Đặt vé").target("/movies/" + m.getMovieId()).build()
                ))
                .build()).toList();

        return AiProviderResult.builder()
                .intent("MY_WATCHLIST")
                .reply(String.format("Bạn đã lưu **%d phim** trong danh sách muốn xem:", watchlist.size()))
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Mở tủ phim").target("/my-cinema?tab=watchlist").build()
                ))
                .quickReplies(List.of("Suất chiếu hôm nay", "Vé của tôi"))
                .build();
    }

    private AiProviderResult handlePromotions(Map<String, Object> entities) {
        List<Promotion> promos = tools.getActivePromotions();
        entities.put("promotionCount", promos.size());
        if (promos.isEmpty()) {
            return AiProviderResult.builder()
                    .intent("PROMOTIONS")
                    .reply("Hiện chưa có chương trình khuyến mãi nào đang mở. Bạn có thể theo dõi trang Ưu đãi để cập nhật sớm nhất.")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Xem trang Ưu đãi").target("/promotions").build()
                    ))
                    .quickReplies(List.of("Phim đang chiếu", "Combo bắp nước"))
                    .build();
        }

        List<ChatCard> cards = promos.stream().limit(4).map(p -> {
            String badge = "percent".equalsIgnoreCase(p.getDiscountType()) && p.getDiscountValue() != null
                    ? "Giảm " + p.getDiscountValue().stripTrailingZeros().toPlainString() + "%"
                    : "Giảm " + formatVnd(p.getDiscountValue());
            List<String> meta = new ArrayList<>();
            if (p.getMinOrderAmount() != null && p.getMinOrderAmount().signum() > 0) {
                meta.add("Đơn tối thiểu " + formatVnd(p.getMinOrderAmount()));
            }
            if (p.getEndDate() != null) {
                meta.add("HSD: " + p.getEndDate().toLocalDate().format(DATE_VN_FMT));
            }
            return ChatCard.builder()
                    .kind("PROMOTION")
                    .title(p.getCode())
                    .subtitle(safe(p.getDescription()))
                    .badge(badge)
                    .imageUrl(p.getImageUrl())
                    .meta(meta)
                    .actions(List.of(
                            ChatAction.builder().type("COPY_VOUCHER").label("Sao chép mã").target(p.getCode()).build(),
                            ChatAction.builder().type("NAVIGATE").label("Xem ưu đãi").target("/promotions").build()
                    ))
                    .build();
        }).toList();

        return AiProviderResult.builder()
                .intent("PROMOTIONS")
                .reply(String.format("Hiện có **%d mã ưu đãi** đang áp dụng. Bạn có thể sao chép mã và nhập ở bước Thanh toán:", promos.size()))
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Tất cả khuyến mãi").target("/promotions").build()
                ))
                .quickReplies(List.of("Phim đang chiếu", "Combo bắp nước", "Hướng dẫn đặt vé"))
                .build();
    }

    private AiProviderResult handleCombos(Map<String, Object> entities) {
        List<FoodCombo> combos = tools.getActiveCombos();
        entities.put("comboCount", combos.size());
        if (combos.isEmpty()) {
            return AiProviderResult.builder()
                    .intent("COMBOS")
                    .reply("Hiện chưa có combo bắp nước nào khả dụng.")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of())
                    .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay"))
                    .build();
        }

        List<ChatCard> cards = combos.stream().limit(5).map(c -> ChatCard.builder()
                .kind("COMBO")
                .title(c.getName())
                .subtitle(safe(c.getDescription()))
                .badge(formatVnd(c.getPrice()))
                .imageUrl(c.getImageUrl())
                .meta(List.of("Có thể chọn thêm ở bước Checkout"))
                .actions(List.of())
                .build()).toList();

        return AiProviderResult.builder()
                .intent("COMBOS")
                .reply("Dưới đây là thực đơn **Combo bắp nước** hiện có tại UTE Cinema (bạn có thể thêm trực tiếp khi thanh toán vé):")
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Đặt vé ngay").target("/showtimes").build()
                ))
                .quickReplies(List.of("Suất chiếu hôm nay", "Khuyến mãi hot"))
                .build();
    }

    private AiProviderResult handleBookingGuide(Map<String, Object> entities) {
        return AiProviderResult.builder()
                .intent("BOOKING_GUIDE")
                .reply("**Quy trình đặt vé tại UTE Cinema rất đơn giản:**\n" +
                        "1. Chọn **Phim** hoặc **Lịch chiếu** phù hợp theo rạp & khung giờ.\n" +
                        "2. Chọn **Ghế ngồi** (hệ thống giữ ghế tạm thời trong thời gian thanh toán).\n" +
                        "3. Chọn thêm **Combo bắp nước**, nhập **Mã khuyến mãi** (nếu có) và thanh toán qua PayPal.\n" +
                        "4. Nhận mã QR vé điện tử ngay trong mục **Vé của tôi** để check-in tại rạp.")
                .detectedEntities(entities)
                .cards(List.of())
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Chọn phim ngay").target("/movies").build(),
                        ChatAction.builder().type("NAVIGATE").label("Xem lịch chiếu").target("/showtimes").build(),
                        ChatAction.builder().type("NAVIGATE").label("Mở ví vé").target("/my-tickets").build()
                ))
                .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay", "Khuyến mãi hot"))
                .build();
    }

    private AiProviderResult handleCinemas(String norm, ChatPageContext ctx, Map<String, Object> entities) {
        List<CinemaDto> allCinemas = tools.findCinemas("");
        List<CinemaDto> matched = allCinemas.stream()
                .filter(c -> {
                    String nName = VietnameseTextNormalizer.normalize(c.name());
                    String nCity = VietnameseTextNormalizer.normalize(c.city());
                    String nAddr = VietnameseTextNormalizer.normalize(c.address());
                    return (!nName.isEmpty() && norm.contains(nName))
                            || (!nCity.isEmpty() && norm.contains(nCity))
                            || Arrays.stream(nAddr.split(",")).map(VietnameseTextNormalizer::normalize)
                            .anyMatch(part -> part.length() >= 4 && norm.contains(part));
                })
                .toList();

        if (matched.isEmpty() && ctx != null && ctx.getCurrentCinemaId() != null) {
            CinemaDto current = tools.getCinemaById(ctx.getCurrentCinemaId());
            if (current != null) matched = List.of(current);
        }
        if (matched.isEmpty()) {
            matched = allCinemas;
        }
        entities.put("cinemaCount", matched.size());

        if (matched.isEmpty()) {
            return AiProviderResult.builder()
                    .intent("CINEMA_INFO")
                    .reply("Hiện chưa có thông tin cụm rạp đang hoạt động.")
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(ChatAction.builder().type("NAVIGATE").label("Trang cụm rạp").target("/cinemas").build()))
                    .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay"))
                    .build();
        }

        List<ChatCard> cards = matched.stream().limit(4).map(c -> {
            List<String> meta = new ArrayList<>();
            if (c.hotline() != null && !c.hotline().isBlank()) meta.add("Hotline: " + c.hotline());
            if (c.openingHours() != null && !c.openingHours().isBlank()) meta.add("Giờ mở cửa: " + c.openingHours());
            if (c.hallCount() != null) meta.add(c.hallCount() + " phòng chiếu");
            return ChatCard.builder()
                    .kind("CINEMA")
                    .title(c.name())
                    .subtitle(safe(c.address()) + (c.city() != null ? " • " + c.city() : ""))
                    .badge(c.city() != null ? c.city() : "UTE Cinema")
                    .imageUrl(c.coverImage())
                    .meta(meta)
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Chi tiết rạp").target("/cinemas/" + c.id()).build(),
                            ChatAction.builder().type("NAVIGATE").label("Lịch chiếu").target("/showtimes?mode=cinema&cinemaId=" + c.id()).build()
                    ))
                    .build();
        }).toList();

        return AiProviderResult.builder()
                .intent("CINEMA_INFO")
                .reply(String.format("Hệ thống UTE Cinema hiện có **%d cụm rạp** phù hợp:", matched.size()))
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Xem tất cả rạp").target("/cinemas").build()
                ))
                .quickReplies(List.of("Suất chiếu hôm nay", "Phim đang chiếu"))
                .build();
    }

    private AiProviderResult handleShowtimes(String norm, ChatPageContext ctx, Map<String, Object> entities) {
        LocalDate targetDate = extractDate(norm);
        entities.put("date", targetDate.toString());

        String timeSlot = extractTimeOfDay(norm);
        if (timeSlot != null) entities.put("timeOfDay", timeSlot);

        MovieDetailDto matchedMovie = findBestMovieInText(norm);
        if (matchedMovie == null && ctx != null && ctx.getCurrentMovieId() != null
                && VietnameseTextNormalizer.containsAny(norm, "phim nay", "nay", "suat chieu", "hom nay", "ngay mai")) {
            matchedMovie = tools.getMovieById(ctx.getCurrentMovieId());
        }
        if (matchedMovie != null) {
            entities.put("movieId", matchedMovie.getId());
            entities.put("movieTitle", matchedMovie.getTitle());
        }

        CinemaDto matchedCinema = findBestCinemaInText(norm);
        if (matchedCinema == null && ctx != null && ctx.getCurrentCinemaId() != null) {
            matchedCinema = tools.getCinemaById(ctx.getCurrentCinemaId());
        }
        if (matchedCinema != null) {
            entities.put("cinemaId", matchedCinema.id());
            entities.put("cinemaName", matchedCinema.name());
        }

        List<CinemaShowtimesDto> grouped = tools.getShowtimesForDate(
                targetDate,
                matchedMovie != null ? matchedMovie.getId() : null,
                matchedCinema != null ? matchedCinema.id() : null
        );

        List<ChatCard> cards = new ArrayList<>();
        for (CinemaShowtimesDto cinemaGroup : grouped) {
            for (MovieShowtimesDto movieGroup : cinemaGroup.movies()) {
                for (ShowtimeSlotDto slot : movieGroup.showtimes()) {
                    if (!matchesTimeOfDay(slot.startTime() != null ? slot.startTime().toLocalTime() : null, timeSlot)) {
                        continue;
                    }
                    String timeStr = slot.startTime() != null ? slot.startTime().toLocalTime().format(TIME_FMT) : "--:--";
                    cards.add(ChatCard.builder()
                            .kind("SHOWTIME")
                            .title(movieGroup.title())
                            .subtitle(String.format("%s • %s (%s)", cinemaGroup.cinemaName(), safe(slot.hallName()), safe(slot.screenType())))
                            .badge(timeStr)
                            .imageUrl(movieGroup.posterUrl())
                            .meta(List.of(
                                    targetDate.format(DATE_VN_FMT),
                                    "Từ " + formatVnd(slot.basePrice())
                            ))
                            .actions(List.of(
                                    ChatAction.builder().type("BOOK_SHOWTIME").label("Chọn ghế").target("/booking/" + slot.showtimeId()).build()
                            ))
                            .build());
                    if (cards.size() >= 6) break;
                }
                if (cards.size() >= 6) break;
            }
            if (cards.size() >= 6) break;
        }

        String dateLabel = targetDate.equals(LocalDate.now(VIETNAM_ZONE)) ? "hôm nay (" + targetDate.format(DATE_VN_FMT) + ")"
                : targetDate.equals(LocalDate.now(VIETNAM_ZONE).plusDays(1)) ? "ngày mai (" + targetDate.format(DATE_VN_FMT) + ")"
                : "ngày " + targetDate.format(DATE_VN_FMT);

        if (cards.isEmpty()) {
            String movieDesc = matchedMovie != null ? " cho phim **" + matchedMovie.getTitle() + "**" : "";
            return AiProviderResult.builder()
                    .intent("SEARCH_SHOWTIME")
                    .reply(String.format("Hiện không còn suất chiếu phù hợp%s vào %s. Bạn có thể kiểm tra ngày khác trên trang Lịch chiếu nhé.", movieDesc, dateLabel))
                    .detectedEntities(entities)
                    .cards(List.of())
                    .actions(List.of(
                            ChatAction.builder().type("NAVIGATE").label("Xem lịch chiếu 7 ngày").target("/showtimes").build(),
                            ChatAction.builder().type("SEND_PROMPT").label("Suất chiếu ngày mai").target("Suất chiếu ngày mai").build()
                    ))
                    .quickReplies(List.of("Suất chiếu ngày mai", "Phim đang chiếu", "Danh sách rạp"))
                    .build();
        }

        StringBuilder reply = new StringBuilder("Đây là các suất chiếu ");
        if (matchedMovie != null) reply.append("phim **").append(matchedMovie.getTitle()).append("** ");
        if (matchedCinema != null) reply.append("tại **").append(matchedCinema.name()).append("** ");
        reply.append("vào ").append(dateLabel).append(". Bấm **Chọn ghế** để vào đặt vé nhanh:");

        return AiProviderResult.builder()
                .intent("SEARCH_SHOWTIME")
                .reply(reply.toString())
                .detectedEntities(entities)
                .cards(cards)
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Mở trang Lịch chiếu").target("/showtimes").build()
                ))
                .quickReplies(List.of("Suất chiếu ngày mai", "Khuyến mãi hot", "Combo bắp nước"))
                .build();
    }

    private AiProviderResult handleMoviesOrFallback(
            String rawMessage,
            String norm,
            ChatPageContext ctx,
            boolean authenticated,
            Map<String, Object> entities
    ) {
        String statusFilter = null;
        if (VietnameseTextNormalizer.containsAny(norm, "dang chieu", "chieu rap", "hom nay xem gi", "now showing")) {
            statusFilter = "now_showing";
        } else if (VietnameseTextNormalizer.containsAny(norm, "sap chieu", "sap ra mat", "coming soon", "thang sau")) {
            statusFilter = "coming_soon";
        }

        String ageFilter = extractAgeRating(norm);
        String genreFilter = extractGenreKeyword(norm);
        if (statusFilter != null) entities.put("status", statusFilter);
        if (ageFilter != null) entities.put("ageRating", ageFilter);
        if (genreFilter != null) entities.put("genre", genreFilter);

        boolean genericMovieListRequest = statusFilter != null && genreFilter == null && ageFilter == null
                && !containsSpecificKeywordAfterMovieWords(norm);

        String searchQuery = genericMovieListRequest ? "" : cleanSearchQuery(norm);
        List<MovieDetailDto> results;
        if (genericMovieListRequest) {
            results = tools.getMoviesByStatus(statusFilter);
        } else {
            results = tools.searchMovies(searchQuery, statusFilter, genreFilter, ageFilter);
            if (results.isEmpty() && (genreFilter != null || ageFilter != null)) {
                results = tools.searchMovies("", statusFilter, genreFilter, ageFilter);
            }
            if (results.isEmpty() && mentionsMovieKeywords(norm)) {
                results = tools.getMoviesByStatus(statusFilter != null ? statusFilter : "now_showing");
            }
        }

        // Context-aware fallback when on /movies/:id asking about trailer/details
        if (results.isEmpty() && ctx != null && ctx.getCurrentMovieId() != null
                && VietnameseTextNormalizer.containsAny(norm, "phim nay", "trailer", "thong tin", "noi dung", "dien vien")) {
            MovieDetailDto current = tools.getMovieById(ctx.getCurrentMovieId());
            if (current != null) results = List.of(current);
        }

        if (!results.isEmpty() && (mentionsMovieKeywords(norm) || genreFilter != null || ageFilter != null || !searchQuery.isEmpty())) {
            entities.put("matchedCount", results.size());
            List<ChatCard> cards = results.stream().limit(5).map(m -> buildMovieCard(m, authenticated)).toList();

            String reply;
            if ("now_showing".equals(statusFilter) && genreFilter == null) {
                reply = String.format("Hiện có **%d phim đang chiếu** tại UTE Cinema. Bạn có thể xem chi tiết, mở trailer hoặc đặt vé:", results.size());
            } else if ("coming_soon".equals(statusFilter) && genreFilter == null) {
                reply = String.format("Có **%d phim sắp chiếu** đáng chú ý. Bạn có thể lưu vào danh sách Phim muốn xem:", results.size());
            } else {
                reply = String.format("Tôi tìm thấy **%d phim** phù hợp với yêu cầu của bạn:", results.size());
            }

            List<ChatAction> globalActions = new ArrayList<>();
            if (!searchQuery.isEmpty() && !genericMovieListRequest) {
                globalActions.add(ChatAction.builder().type("NAVIGATE").label("Tìm trên trang Phim").target("/movies?q=" + searchQuery).build());
            } else {
                globalActions.add(ChatAction.builder().type("NAVIGATE").label("Xem tất cả phim").target("/movies").build());
            }

            return AiProviderResult.builder()
                    .intent(genericMovieListRequest ? "MOVIE_RECOMMENDATION" : "SEARCH_MOVIE")
                    .reply(reply)
                    .detectedEntities(entities)
                    .cards(cards)
                    .actions(globalActions)
                    .quickReplies(List.of("Suất chiếu hôm nay", "Phim sắp chiếu", "Khuyến mãi hot"))
                    .build();
        }

        return AiProviderResult.builder()
                .intent("FALLBACK")
                .reply("Mình chưa hiểu rõ yêu cầu \"" + rawMessage + "\". Bạn có thể hỏi mình về:\n" +
                        "• **Tìm phim** theo tên, thể loại (hành động, kinh dị, hoạt hình...), đang chiếu/sắp chiếu\n" +
                        "• **Suất chiếu** hôm nay, ngày mai, buổi tối hoặc theo rạp\n" +
                        "• **Khuyến mãi**, **Combo bắp nước**, **Thông tin cụm rạp** hoặc **Vé của tôi**")
                .detectedEntities(entities)
                .cards(List.of())
                .actions(List.of(
                        ChatAction.builder().type("NAVIGATE").label("Trang Phim").target("/movies").build(),
                        ChatAction.builder().type("NAVIGATE").label("Lịch chiếu").target("/showtimes").build()
                ))
                .quickReplies(List.of("Phim đang chiếu", "Suất chiếu hôm nay", "Khuyến mãi hot", "Combo bắp nước"))
                .build();
    }

    private ChatCard buildMovieCard(MovieDetailDto m, boolean authenticated) {
        List<String> meta = new ArrayList<>();
        if (m.getDurationMinutes() != null) meta.add(m.getDurationMinutes() + " phút");
        meta.add(statusLabel(m.getStatus()));
        if (m.getReleaseDate() != null && "coming_soon".equalsIgnoreCase(m.getStatus())) {
            meta.add("KC: " + m.getReleaseDate().format(DATE_VN_FMT));
        }

        List<ChatAction> actions = new ArrayList<>();
        actions.add(ChatAction.builder().type("NAVIGATE").label("Chi tiết").target("/movies/" + m.getId()).build());
        if (m.getTrailerUrl() != null && !m.getTrailerUrl().isBlank()) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("movie", Map.of(
                    "id", m.getId(),
                    "title", safe(m.getTitle()),
                    "posterUrl", safe(m.getPosterUrl()),
                    "trailerUrl", safe(m.getTrailerUrl())
            ));
            actions.add(ChatAction.builder()
                    .type("OPEN_TRAILER")
                    .label("Trailer")
                    .target(m.getTrailerUrl())
                    .payload(payload)
                    .build());
        }
        if (authenticated) {
            actions.add(ChatAction.builder()
                    .type("ADD_WATCHLIST")
                    .label("Lưu phim")
                    .target(String.valueOf(m.getId()))
                    .payload(Map.of("movieId", m.getId(), "title", safe(m.getTitle())))
                    .build());
        }

        return ChatCard.builder()
                .kind("MOVIE")
                .title(m.getTitle())
                .subtitle(m.getGenres() != null && !m.getGenres().isEmpty() ? String.join(", ", m.getGenres()) : safe(m.getDirector()))
                .badge(m.getAgeRating() != null && !m.getAgeRating().isBlank() ? m.getAgeRating() : "2D")
                .imageUrl(m.getPosterUrl())
                .meta(meta)
                .actions(actions)
                .build();
    }

    private MovieDetailDto findBestMovieInText(String norm) {
        List<MovieDetailDto> all = tools.getMoviesByStatus("all");
        MovieDetailDto best = null;
        int bestLen = 0;
        for (MovieDetailDto m : all) {
            if ("ended".equalsIgnoreCase(m.getStatus())) continue;
            String t1 = VietnameseTextNormalizer.normalize(m.getTitle());
            String t2 = VietnameseTextNormalizer.normalize(m.getOriginalTitle());
            if (t1.length() >= 3 && norm.contains(t1) && t1.length() > bestLen) {
                best = m;
                bestLen = t1.length();
            } else if (t2.length() >= 3 && norm.contains(t2) && t2.length() > bestLen) {
                best = m;
                bestLen = t2.length();
            }
        }
        return best;
    }

    private CinemaDto findBestCinemaInText(String norm) {
        List<CinemaDto> all = tools.findCinemas("");
        for (CinemaDto c : all) {
            String nName = VietnameseTextNormalizer.normalize(c.name());
            if (nName.length() >= 4 && norm.contains(nName)) {
                return c;
            }
        }
        return null;
    }

    private LocalDate extractDate(String norm) {
        LocalDate today = LocalDate.now(VIETNAM_ZONE);
        if (norm.contains("ngay kia") || norm.contains("ngay mot")) return today.plusDays(2);
        if (norm.contains("ngay mai") || norm.contains("mai chieu") || norm.endsWith(" mai")) return today.plusDays(1);
        if (norm.contains("cuoi tuan")) return today.with(TemporalAdjusters.nextOrSame(DayOfWeek.SATURDAY));

        Matcher iso = ISO_DATE_PATTERN.matcher(norm);
        if (iso.find()) {
            try {
                return LocalDate.parse(iso.group(0));
            } catch (Exception ignored) {}
        }
        Matcher ddmm = DD_MM_PATTERN.matcher(norm);
        if (ddmm.find()) {
            try {
                int day = Integer.parseInt(ddmm.group(1));
                int month = Integer.parseInt(ddmm.group(2));
                int year = ddmm.group(3) != null ? Integer.parseInt(ddmm.group(3)) : today.getYear();
                return LocalDate.of(year, month, day);
            } catch (Exception ignored) {}
        }
        return today;
    }

    private String extractTimeOfDay(String norm) {
        if (VietnameseTextNormalizer.containsAny(norm, "buoi sang", "sang nay", "sang mai")) return "MORNING";
        if (VietnameseTextNormalizer.containsAny(norm, "buoi chieu", "chieu nay", "chieu mai")) return "AFTERNOON";
        if (VietnameseTextNormalizer.containsAny(norm, "buoi toi", "toi nay", "toi mai", "suat toi", "dem")) return "EVENING";
        return null;
    }

    private boolean matchesTimeOfDay(LocalTime time, String slot) {
        if (slot == null || time == null) return true;
        return switch (slot) {
            case "MORNING" -> time.isBefore(LocalTime.of(12, 0));
            case "AFTERNOON" -> !time.isBefore(LocalTime.of(12, 0)) && time.isBefore(LocalTime.of(17, 30));
            case "EVENING" -> !time.isBefore(LocalTime.of(17, 30));
            default -> true;
        };
    }

    private String extractAgeRating(String norm) {
        if (norm.matches(".*\\bt18\\b.*") || norm.contains("18+")) return "T18";
        if (norm.matches(".*\\bt16\\b.*") || norm.contains("16+")) return "T16";
        if (norm.matches(".*\\bt13\\b.*") || norm.contains("13+")) return "T13";
        if (norm.matches(".*\\bphan loai k\\b.*") || norm.contains("tre em")) return "P";
        return null;
    }

    private String extractGenreKeyword(String norm) {
        for (GenreDto g : tools.getGenres()) {
            String ng = VietnameseTextNormalizer.normalize(g.name());
            if (!ng.isEmpty() && norm.contains(ng)) {
                return g.name();
            }
        }
        Map<String, String> aliases = Map.ofEntries(
                Map.entry("hanh dong", "Hành động"),
                Map.entry("action", "Hành động"),
                Map.entry("kinh di", "Kinh dị"),
                Map.entry("horror", "Kinh dị"),
                Map.entry("tinh cam", "Tình cảm"),
                Map.entry("lang man", "Tình cảm"),
                Map.entry("hoat hinh", "Hoạt hình"),
                Map.entry("anime", "Hoạt hình"),
                Map.entry("hai huoc", "Hài"),
                Map.entry("phim hai", "Hài"),
                Map.entry("khoa hoc", "Khoa học"),
                Map.entry("vien tuong", "Viễn tưởng"),
                Map.entry("tam ly", "Tâm lý"),
                Map.entry("gia dinh", "Gia đình"),
                Map.entry("phieu luu", "Phiêu lưu")
        );
        for (Map.Entry<String, String> entry : aliases.entrySet()) {
            if (norm.contains(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    private boolean containsSpecificKeywordAfterMovieWords(String norm) {
        String cleaned = cleanSearchQuery(norm);
        return cleaned.length() >= 2;
    }

    private String cleanSearchQuery(String norm) {
        String[] stopPhrases = {
                "tim giup toi", "goi y cho toi", "cho toi xem", "hay goi y", "goi y",
                "tim kiem", "tim phim", "xem phim", "phim dang chieu", "phim sap chieu",
                "dang chieu", "sap chieu", "the loai", "phim gi", "co phim nao",
                "phim nao hay", "hom nay", "ngay mai", "phim", "nao", "hay", "cho minh",
                "giup minh", "tu van", "muon xem", "co khong", "khong", "voi", "nhe", "a"
        };
        String result = " " + norm + " ";
        for (String phrase : stopPhrases) {
            result = result.replace(" " + phrase + " ", " ");
        }
        return result.trim().replaceAll("\\s+", " ");
    }

    private static String statusLabel(String status) {
        if ("now_showing".equalsIgnoreCase(status)) return "Đang chiếu";
        if ("coming_soon".equalsIgnoreCase(status)) return "Sắp chiếu";
        return "Đã kết thúc";
    }

    private static String bucketLabel(String bucket, String status) {
        if ("UPCOMING".equalsIgnoreCase(bucket)) return "Sắp chiếu";
        if ("COMPLETED".equalsIgnoreCase(bucket)) return "Đã xem";
        if ("PENDING".equalsIgnoreCase(bucket)) return "Chờ thanh toán";
        if ("CANCELLED".equalsIgnoreCase(bucket)) return "Đã hủy";
        return status != null ? status : "Vé";
    }

    private static String formatVnd(BigDecimal amount) {
        if (amount == null) return "0 đ";
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN"));
        return nf.format(amount) + " đ";
    }

    private static String safe(String v) {
        return v == null ? "" : v;
    }
}
