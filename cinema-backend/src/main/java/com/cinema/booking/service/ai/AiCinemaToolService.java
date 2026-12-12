package com.cinema.booking.service.ai;

import com.cinema.booking.dto.CatalogDtos.CinemaDto;
import com.cinema.booking.dto.CatalogDtos.CinemaShowtimesDto;
import com.cinema.booking.dto.CatalogDtos.GenreDto;
import com.cinema.booking.dto.MovieDtos.MovieDetailDto;
import com.cinema.booking.dto.MyCinemaDtos.TicketWalletBookingDto;
import com.cinema.booking.dto.MyCinemaDtos.WatchlistMovieDto;
import com.cinema.booking.entity.FoodCombo;
import com.cinema.booking.entity.Promotion;
import com.cinema.booking.service.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AiCinemaToolService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final MovieService movieService;
    private final CatalogService catalogService;
    private final PromotionService promotionService;
    private final FoodComboService foodComboService;
    private final MyCinemaService myCinemaService;
    private final WatchlistService watchlistService;

    public List<MovieDetailDto> getMoviesByStatus(String status) {
        return movieService.getAllMovies(status);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public MovieDetailDto getMovieById(Long movieId) {
        if (movieId == null) return null;
        try {
            return movieService.getMovieById(movieId);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    public List<GenreDto> getGenres() {
        return catalogService.getGenres();
    }

    public List<MovieDetailDto> searchMovies(String normalizedQuery, String statusFilter, String genreFilter, String ageFilter) {
        List<MovieDetailDto> pool = (statusFilter != null && !statusFilter.isBlank())
                ? movieService.getAllMovies(statusFilter)
                : movieService.getAllMovies("all");

        String nQuery = VietnameseTextNormalizer.normalize(normalizedQuery);
        String nGenre = VietnameseTextNormalizer.normalize(genreFilter);
        String nAge = ageFilter == null ? "" : ageFilter.trim().toUpperCase(Locale.ROOT);

        return pool.stream()
                .filter(m -> !"ended".equalsIgnoreCase(m.getStatus()))
                .filter(m -> nAge.isEmpty() || (m.getAgeRating() != null && m.getAgeRating().equalsIgnoreCase(nAge)))
                .filter(m -> {
                    if (nGenre.isEmpty()) return true;
                    if (m.getGenres() == null) return false;
                    return m.getGenres().stream()
                            .map(VietnameseTextNormalizer::normalize)
                            .anyMatch(g -> g.contains(nGenre));
                })
                .filter(m -> {
                    if (nQuery.isEmpty()) return true;
                    String haystack = VietnameseTextNormalizer.normalize(
                            String.join(" ",
                                    safe(m.getTitle()),
                                    safe(m.getOriginalTitle()),
                                    safe(m.getDirector()),
                                    safe(m.getCast()),
                                    safe(m.getDescription()),
                                    m.getGenres() != null ? String.join(" ", m.getGenres()) : ""
                            )
                    );
                    if (haystack.contains(nQuery)) return true;
                    String[] tokens = nQuery.split(" ");
                    long matchedTokens = Arrays.stream(tokens)
                            .filter(t -> t.length() >= 2 && haystack.contains(t))
                            .count();
                    return tokens.length > 0 && matchedTokens >= Math.min(2, tokens.length);
                })
                .toList();
    }

    public List<CinemaShowtimesDto> getShowtimesForDate(LocalDate date, Long movieId, Long cinemaId) {
        LocalDate target = date != null ? date : LocalDate.now(VIETNAM_ZONE);
        return catalogService.getShowtimesGroupedByCinema(target.toString(), movieId, cinemaId);
    }

    public List<CinemaDto> findCinemas(String normalizedQuery) {
        List<CinemaDto> all = catalogService.getCinemas(null);
        String nQuery = VietnameseTextNormalizer.normalize(normalizedQuery);
        if (nQuery.isEmpty()) {
            return all;
        }
        return all.stream()
                .filter(c -> {
                    String haystack = VietnameseTextNormalizer.normalize(
                            safe(c.name()) + " " + safe(c.city()) + " " + safe(c.address())
                    );
                    return haystack.contains(nQuery);
                })
                .toList();
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public CinemaDto getCinemaById(Long cinemaId) {
        if (cinemaId == null) return null;
        try {
            return catalogService.getCinema(cinemaId);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    public List<Promotion> getActivePromotions() {
        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        return promotionService.getAvailablePromotions().stream()
                .filter(p -> p.getEndDate() == null || !now.isAfter(p.getEndDate()))
                .toList();
    }

    public List<FoodCombo> getActiveCombos() {
        return foodComboService.getAllCombos().stream()
                .filter(c -> !Boolean.FALSE.equals(c.getIsAvailable()))
                .toList();
    }

    public List<TicketWalletBookingDto> getCustomerBookings(Long userId) {
        if (userId == null) return List.of();
        return myCinemaService.getTicketWallet(userId);
    }

    public List<WatchlistMovieDto> getCustomerWatchlist(Long userId) {
        if (userId == null) return List.of();
        return watchlistService.getWatchlist(userId);
    }

    public String buildCinemaSnapshotText(Long userId) {
        StringBuilder sb = new StringBuilder();
        List<MovieDetailDto> nowShowing = getMoviesByStatus("now_showing");
        List<MovieDetailDto> comingSoon = getMoviesByStatus("coming_soon");
        List<CinemaDto> cinemas = findCinemas("");
        List<Promotion> promos = getActivePromotions();
        List<FoodCombo> combos = getActiveCombos();

        sb.append("=== PHIM DANG CHIEU ===\n");
        nowShowing.stream().limit(15).forEach(m ->
                sb.append(String.format("- id=%d | %s (%s, %s phut) | The loai: %s%n",
                        m.getId(), m.getTitle(), safe(m.getAgeRating()),
                        m.getDurationMinutes() != null ? m.getDurationMinutes() : 0,
                        m.getGenres() != null ? String.join(", ", m.getGenres()) : ""))
        );

        sb.append("\n=== PHIM SAP CHIEU ===\n");
        comingSoon.stream().limit(10).forEach(m ->
                sb.append(String.format("- id=%d | %s | Khoi chieu: %s%n",
                        m.getId(), m.getTitle(), m.getReleaseDate()))
        );

        sb.append("\n=== CUM RAP ===\n");
        cinemas.forEach(c ->
                sb.append(String.format("- id=%d | %s (%s) - %s%n", c.id(), c.name(), safe(c.city()), safe(c.address())))
        );

        sb.append("\n=== SUAT CHIEU HOM NAY ===\n");
        List<CinemaShowtimesDto> todayShowtimes = getShowtimesForDate(LocalDate.now(VIETNAM_ZONE), null, null);
        todayShowtimes.stream().limit(6).forEach(cs -> {
            sb.append("- ").append(cs.cinemaName()).append(": ");
            cs.movies().stream().limit(4).forEach(ms -> {
                sb.append(ms.title()).append(" [");
                ms.showtimes().stream().limit(4).forEach(slot ->
                        sb.append(String.format("showtimeId=%d %s, ", slot.showtimeId(),
                                slot.startTime() != null ? slot.startTime().toLocalTime().toString() : ""))
                );
                sb.append("]; ");
            });
            sb.append("\n");
        });

        sb.append("\n=== KHUYEN MAI ===\n");
        promos.stream().limit(6).forEach(p ->
                sb.append(String.format("- code=%s | %s%n", p.getCode(), safe(p.getDescription())))
        );

        sb.append("\n=== COMBO BAP NUOC ===\n");
        combos.stream().limit(6).forEach(c ->
                sb.append(String.format("- %s: %s VND (%s)%n", c.getName(), c.getPrice(), safe(c.getDescription())))
        );

        if (userId != null) {
            try {
                List<TicketWalletBookingDto> bookings = getCustomerBookings(userId);
                sb.append("\n=== VE CUA KHACH HANG ===\n");
                bookings.stream().limit(5).forEach(b ->
                        sb.append(String.format("- code=%s | %s | %s | %s | bucket=%s%n",
                                b.getBookingCode(), b.getMovieTitle(), b.getCinemaName(), b.getShowtimeStart(), b.getTimeBucket()))
                );
            } catch (Exception ignored) {
                // Keep chatbot responsive even if customer booking history has orphaned legacy rows
            }
        }
        return sb.toString();
    }

    private static String safe(String v) {
        return v == null ? "" : v;
    }
}
