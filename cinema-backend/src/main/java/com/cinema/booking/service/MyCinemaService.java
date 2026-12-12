package com.cinema.booking.service;

import com.cinema.booking.dto.AuthDtos.UserDto;
import com.cinema.booking.dto.BookingDtos.TicketDto;
import com.cinema.booking.dto.MyCinemaDtos.*;
import com.cinema.booking.entity.*;
import com.cinema.booking.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
public class MyCinemaService {

    private static final int MAX_AVATAR_DIMENSION = 4096;

    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final CinemaRepository cinemaRepository;
    private final WatchlistService watchlistService;
    private final WatchlistRepository watchlistRepository;
    private final MediaAssetService mediaAssetService;
    private final MediaAssetRepository mediaAssetRepository;
    private final AuthService authService;

    @Transactional(readOnly = true)
    public OverviewResponse getOverview(Long userId) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        List<Booking> allBookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId);
        Map<Long, Cinema> cinemaMap = loadCinemaMap(allBookings);
        Map<Long, List<Ticket>> ticketsMap = loadTicketsMap(allBookings);
        Map<Long, List<BookingCombo>> combosMap = loadCombosMap(allBookings);
        LocalDateTime now = LocalDateTime.now();

        List<Booking> paidBookings = allBookings.stream()
                .filter(b -> "paid".equalsIgnoreCase(b.getStatus()))
                .toList();

        long totalTickets = paidBookings.stream()
                .mapToLong(b -> ticketsMap.getOrDefault(b.getId(), List.of()).size())
                .sum();

        long distinctMovies = paidBookings.stream()
                .map(b -> b.getShowtime() != null && b.getShowtime().getMovie() != null ? b.getShowtime().getMovie().getId() : null)
                .filter(Objects::nonNull)
                .distinct()
                .count();

        long distinctCinemas = paidBookings.stream()
                .map(b -> b.getShowtime() != null && b.getShowtime().getHall() != null ? b.getShowtime().getHall().getCinemaId() : null)
                .filter(Objects::nonNull)
                .distinct()
                .count();

        BigDecimal totalSpent = paidBookings.stream()
                .map(Booking::getFinalAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        long upcomingCount = paidBookings.stream()
                .filter(b -> b.getShowtime() != null && b.getShowtime().getStartTime() != null && b.getShowtime().getStartTime().isAfter(now))
                .count();

        long completedCount = paidBookings.size() - upcomingCount;

        TicketWalletBookingDto nextScreening = paidBookings.stream()
                .filter(b -> b.getShowtime() != null && b.getShowtime().getStartTime() != null && b.getShowtime().getStartTime().isAfter(now))
                .min(Comparator.comparing(b -> b.getShowtime().getStartTime()))
                .map(b -> mapBookingToWalletDto(b, cinemaMap, ticketsMap.getOrDefault(b.getId(), List.of()), combosMap.getOrDefault(b.getId(), List.of()), now))
                .orElse(null);

        List<WatchlistMovieDto> latestWatchlist = watchlistService.getWatchlist(userId).stream()
                .limit(4)
                .toList();

        List<TicketWalletBookingDto> recentActivity = allBookings.stream()
                .limit(3)
                .map(b -> mapBookingToWalletDto(b, cinemaMap, ticketsMap.getOrDefault(b.getId(), List.of()), combosMap.getOrDefault(b.getId(), List.of()), now))
                .toList();

        return OverviewResponse.builder()
                .profile(authService.mapToUserDto(user))
                .stats(MemberStats.builder()
                        .totalPaidBookings(paidBookings.size())
                        .totalTickets(totalTickets)
                        .distinctMoviesWatched(distinctMovies)
                        .distinctCinemasVisited(distinctCinemas)
                        .totalSpent(totalSpent)
                        .watchlistCount(watchlistRepository.countByUserId(userId))
                        .upcomingCount(upcomingCount)
                        .completedCount(completedCount)
                        .build())
                .nextScreening(nextScreening)
                .latestWatchlist(latestWatchlist)
                .recentActivity(recentActivity)
                .build();
    }

    @Transactional(readOnly = true)
    public List<TicketWalletBookingDto> getTicketWallet(Long userId) {
        HoldService.requireUser(userId);
        List<Booking> allBookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId);
        Map<Long, Cinema> cinemaMap = loadCinemaMap(allBookings);
        Map<Long, List<Ticket>> ticketsMap = loadTicketsMap(allBookings);
        Map<Long, List<BookingCombo>> combosMap = loadCombosMap(allBookings);
        LocalDateTime now = LocalDateTime.now();
        return allBookings.stream()
                .map(b -> mapBookingToWalletDto(b, cinemaMap, ticketsMap.getOrDefault(b.getId(), List.of()), combosMap.getOrDefault(b.getId(), List.of()), now))
                .toList();
    }

    @Transactional(readOnly = true)
    public PassportResponse getPassport(Long userId) {
        HoldService.requireUser(userId);
        List<Booking> paidBookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(b -> "paid".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getShowtime() != null && b.getShowtime().getMovie() != null)
                .toList();

        Map<Long, Cinema> cinemaMap = loadCinemaMap(paidBookings);
        Map<Long, List<Ticket>> ticketsMap = loadTicketsMap(paidBookings);
        List<PassportStampDto> stamps = new ArrayList<>();
        Map<Long, List<Booking>> byCinema = new LinkedHashMap<>();
        Map<String, Long> genreCounts = new HashMap<>();

        for (Booking b : paidBookings) {
            Showtime s = b.getShowtime();
            Movie m = s.getMovie();
            Long cinemaId = s.getHall() != null ? s.getHall().getCinemaId() : null;
            Cinema cinema = cinemaId != null ? cinemaMap.get(cinemaId) : null;
            String cinemaName = cinema != null ? cinema.getName() : "UTE Cinema";

            List<String> genres = m.getGenres().stream().map(Genre::getName).sorted().toList();
            for (String g : genres) {
                genreCounts.merge(g, 1L, Long::sum);
            }

            if (cinemaId != null) {
                byCinema.computeIfAbsent(cinemaId, k -> new ArrayList<>()).add(b);
            }

            boolean checkedIn = ticketsMap.getOrDefault(b.getId(), List.of()).stream().anyMatch(t -> "used".equalsIgnoreCase(t.getStatus()));
            stamps.add(PassportStampDto.builder()
                    .movieId(m.getId())
                    .movieTitle(m.getTitle())
                    .moviePoster(mediaAssetService.resolveMediaUrl(m.getPosterMediaAssetId(), m.getPosterUrl()))
                    .genres(genres)
                    .cinemaName(cinemaName)
                    .hallName(s.getHall() != null ? s.getHall().getName() : "")
                    .showtimeStart(s.getStartTime())
                    .seatNumbers(b.getTickets().stream()
                            .map(t -> t.getSeat() != null ? t.getSeat().getSeatNumber() : "")
                            .filter(str -> !str.isBlank())
                            .toList())
                    .bookingCode(b.getBookingCode())
                    .checkedIn(checkedIn)
                    .build());
        }

        List<VisitedCinemaDto> visitedCinemas = byCinema.entrySet().stream()
                .map(entry -> {
                    Cinema c = cinemaMap.get(entry.getKey());
                    LocalDateTime lastVisit = entry.getValue().stream()
                            .map(b -> b.getShowtime().getStartTime())
                            .filter(Objects::nonNull)
                            .max(LocalDateTime::compareTo)
                            .orElse(null);
                    return VisitedCinemaDto.builder()
                            .cinemaId(entry.getKey())
                            .cinemaName(c != null ? c.getName() : "UTE Cinema")
                            .city(c != null ? c.getCity() : "")
                            .visitCount(entry.getValue().size())
                            .lastVisitAt(lastVisit)
                            .build();
                })
                .sorted(Comparator.comparingLong(VisitedCinemaDto::getVisitCount).reversed())
                .toList();

        List<GenreStatDto> favoriteGenres = genreCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(6)
                .map(e -> GenreStatDto.builder().name(e.getKey()).count(e.getValue()).build())
                .toList();

        return PassportResponse.builder()
                .totalStamps(stamps.size())
                .totalCinemasVisited(visitedCinemas.size())
                .stamps(stamps)
                .visitedCinemas(visitedCinemas)
                .favoriteGenres(favoriteGenres)
                .build();
    }

    @Transactional(readOnly = true)
    public RecapResponse getRecap(Long userId) {
        HoldService.requireUser(userId);
        List<Booking> paidBookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(b -> "paid".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getShowtime() != null && b.getShowtime().getMovie() != null)
                .toList();

        if (paidBookings.isEmpty()) {
            return RecapResponse.builder()
                    .hasData(false)
                    .totalMovies(0)
                    .totalTickets(0)
                    .totalScreenings(0)
                    .totalMinutesWatched(0)
                    .totalSpent(BigDecimal.ZERO)
                    .highlights(List.of())
                    .build();
        }

        PassportResponse passport = getPassport(userId);
        long totalMovies = paidBookings.stream().map(b -> b.getShowtime().getMovie().getId()).distinct().count();
        long totalTickets = paidBookings.stream().mapToLong(b -> b.getTickets().size()).sum();
        long totalMinutes = paidBookings.stream()
                .mapToLong(b -> b.getShowtime().getMovie().getDurationMinutes() != null ? b.getShowtime().getMovie().getDurationMinutes() : 0)
                .sum();
        BigDecimal totalSpent = paidBookings.stream()
                .map(Booking::getFinalAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        String topGenre = passport.getFavoriteGenres().isEmpty() ? null : passport.getFavoriteGenres().get(0).getName();
        String topCinema = passport.getVisitedCinemas().isEmpty() ? null : passport.getVisitedCinemas().get(0).getCinemaName();

        Map<String, Long> slotCounts = new HashMap<>();
        Map<String, Long> rowCounts = new HashMap<>();
        for (Booking b : paidBookings) {
            if (b.getShowtime().getStartTime() != null) {
                int hour = b.getShowtime().getStartTime().getHour();
                String slot = hour < 12 ? "Suất sáng" : hour < 17 ? "Suất chiều" : hour < 21 ? "Suất tối" : "Suất khuya";
                slotCounts.merge(slot, 1L, Long::sum);
            }
            for (Ticket t : b.getTickets()) {
                if (t.getSeat() != null && t.getSeat().getSeatNumber() != null && !t.getSeat().getSeatNumber().isBlank()) {
                    String row = t.getSeat().getSeatNumber().replaceAll("[^A-Za-z]", "");
                    if (!row.isBlank()) {
                        rowCounts.merge("Hàng " + row.toUpperCase(Locale.ROOT), 1L, Long::sum);
                    }
                }
            }
        }

        String topTimeSlot = slotCounts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse(null);

        String favoriteSeatRow = rowCounts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse(null);

        LocalDateTime firstScreening = paidBookings.stream()
                .map(b -> b.getShowtime().getStartTime())
                .filter(Objects::nonNull)
                .min(LocalDateTime::compareTo)
                .orElse(null);

        LocalDateTime latestScreening = paidBookings.stream()
                .map(b -> b.getShowtime().getStartTime())
                .filter(Objects::nonNull)
                .max(LocalDateTime::compareTo)
                .orElse(null);

        return RecapResponse.builder()
                .hasData(true)
                .totalMovies(totalMovies)
                .totalTickets(totalTickets)
                .totalScreenings(paidBookings.size())
                .totalMinutesWatched(totalMinutes)
                .totalSpent(totalSpent)
                .topGenre(topGenre)
                .topCinema(topCinema)
                .topTimeSlot(topTimeSlot)
                .favoriteSeatRow(favoriteSeatRow)
                .firstScreeningDate(firstScreening)
                .latestScreeningDate(latestScreening)
                .highlights(passport.getStamps().stream().limit(4).toList())
                .build();
    }

    @Transactional
    public UserDto uploadAvatar(Long userId, MultipartFile file) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        validateAvatarImage(file);

        String oldAssetId = user.getAvatarAssetId();
        var assetDto = mediaAssetService.uploadDirect(
                file,
                MediaAsset.Category.AVATAR,
                "Avatar " + user.getFullName(),
                user.getFullName(),
                "My Cinema Avatar",
                userId
        );

        user.setAvatarAssetId(assetDto.id());
        user.setAvatarUrl(null);
        user = userRepository.save(user);

        cleanupOldAvatarAsset(oldAssetId, userId);
        return authService.mapToUserDto(user);
    }

    @Transactional
    public UserDto deleteAvatar(Long userId) {
        HoldService.requireUser(userId);
        User user = getUserOrThrow(userId);
        String oldAssetId = user.getAvatarAssetId();
        user.setAvatarAssetId(null);
        user.setAvatarUrl(null);
        user = userRepository.save(user);
        cleanupOldAvatarAsset(oldAssetId, userId);
        return authService.mapToUserDto(user);
    }

    private void cleanupOldAvatarAsset(String oldAssetId, Long userId) {
        if (oldAssetId == null || oldAssetId.isBlank()) return;
        mediaAssetRepository.findById(oldAssetId).ifPresent(asset -> {
            if (Objects.equals(asset.getUploadedBy(), userId) && asset.getCategory() == MediaAsset.Category.AVATAR) {
                try {
                    mediaAssetService.deleteAsset(oldAssetId);
                } catch (Exception e) {
                    log.warn("Could not delete previous avatar asset {}: {}", oldAssetId, e.getMessage());
                }
            }
        });
    }

    private void validateAvatarImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn file ảnh đại diện.");
        }
        String ct = file.getContentType();
        if (ct == null || (!ct.equalsIgnoreCase("image/jpeg") && !ct.equalsIgnoreCase("image/png") && !ct.equalsIgnoreCase("image/webp"))) {
            throw new IllegalArgumentException("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.");
        }
        try {
            byte[] bytes = file.getBytes();
            if (ct.equalsIgnoreCase("image/webp")) {
                if (bytes.length < 12 || bytes[0] != 'R' || bytes[1] != 'I' || bytes[2] != 'F' || bytes[3] != 'F'
                        || bytes[8] != 'W' || bytes[9] != 'E' || bytes[10] != 'B' || bytes[11] != 'P') {
                    throw new IllegalArgumentException("File WebP không hợp lệ.");
                }
                return;
            }
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(bytes));
            if (img == null || img.getWidth() <= 0 || img.getHeight() <= 0) {
                throw new IllegalArgumentException("Không thể đọc dữ liệu ảnh. Vui lòng chọn ảnh hợp lệ.");
            }
            if (img.getWidth() > MAX_AVATAR_DIMENSION || img.getHeight() > MAX_AVATAR_DIMENSION) {
                throw new IllegalArgumentException("Kích thước ảnh quá lớn (tối đa 4096x4096px).");
            }
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("File ảnh bị hỏng hoặc không hợp lệ.");
        }
    }

    private TicketWalletBookingDto mapBookingToWalletDto(
            Booking b,
            Map<Long, Cinema> cinemaMap,
            List<Ticket> bookingTickets,
            List<BookingCombo> bookingCombos,
            LocalDateTime now
    ) {
        Showtime s = b.getShowtime();
        Movie m = s != null ? s.getMovie() : null;
        Long cinemaId = (s != null && s.getHall() != null) ? s.getHall().getCinemaId() : null;
        Cinema c = cinemaId != null ? cinemaMap.get(cinemaId) : null;

        String upperStatus = b.getStatus() != null ? b.getStatus().toUpperCase(Locale.ROOT) : "PENDING";
        String timeBucket;
        if ("PAID".equals(upperStatus)) {
            timeBucket = (s != null && s.getStartTime() != null && s.getStartTime().isAfter(now)) ? "UPCOMING" : "COMPLETED";
        } else if ("CANCELLED".equals(upperStatus) || "EXPIRED".equals(upperStatus)) {
            timeBucket = "CANCELLED";
        } else {
            timeBucket = "PENDING";
        }

        List<TicketDto> ticketDtos = bookingTickets.stream().map(t -> TicketDto.builder()
                .id(t.getId())
                .ticketCode("paid".equalsIgnoreCase(b.getStatus()) ? t.getTicketCode() : null)
                .seatNumber(t.getSeat() != null ? t.getSeat().getSeatNumber() : "")
                .price(t.getPrice())
                .qrPayload("paid".equalsIgnoreCase(b.getStatus()) ? t.getTicketCode() : null)
                .status("paid".equalsIgnoreCase(b.getStatus())
                        ? ("used".equalsIgnoreCase(t.getStatus()) ? "CHECKED_IN" : "PAID")
                        : ("cancelled".equalsIgnoreCase(t.getStatus()) ? "CANCELLED" : "PENDING_PAYMENT"))
                .build()).toList();

        List<ComboItemDto> comboDtos = bookingCombos.stream()
                .map(bc -> ComboItemDto.builder()
                        .name(bc.getCombo() != null ? bc.getCombo().getName() : "Combo")
                        .quantity(bc.getQuantity())
                        .subtotal(bc.getUnitPrice().multiply(BigDecimal.valueOf(bc.getQuantity())))
                        .build())
                .toList();

        return TicketWalletBookingDto.builder()
                .id(b.getId())
                .bookingCode(b.getBookingCode())
                .movieId(m != null ? m.getId() : null)
                .movieTitle(m != null ? m.getTitle() : "")
                .moviePoster(m != null ? mediaAssetService.resolveMediaUrl(m.getPosterMediaAssetId(), m.getPosterUrl()) : "")
                .movieAgeRating(m != null ? m.getAgeRating() : null)
                .movieDurationMinutes(m != null ? m.getDurationMinutes() : null)
                .cinemaId(cinemaId)
                .cinemaName(c != null ? c.getName() : "UTE Cinema")
                .cinemaAddress(c != null ? c.getAddress() : "")
                .hallName(s != null && s.getHall() != null ? s.getHall().getName() : "")
                .showtimeStart(s != null ? s.getStartTime() : null)
                .seatNumbers(bookingTickets.stream().map(t -> t.getSeat() != null ? t.getSeat().getSeatNumber() : "").toList())
                .combos(comboDtos)
                .totalAmount(b.getTotalAmount())
                .discountAmount(b.getDiscountAmount())
                .finalAmount(b.getFinalAmount())
                .paymentMethod(b.getPaymentMethod())
                .status(upperStatus)
                .timeBucket(timeBucket)
                .expiresAt(b.getExpiresAt())
                .createdAt(b.getCreatedAt())
                .tickets(ticketDtos)
                .build();
    }

    private Map<Long, List<Ticket>> loadTicketsMap(List<Booking> bookings) {
        List<Long> ids = bookings.stream().map(Booking::getId).filter(Objects::nonNull).toList();
        if (ids.isEmpty()) return Map.of();
        Map<Long, List<Ticket>> map = new HashMap<>();
        for (Object[] row : bookingRepository.findTicketsGroupedByBookingIds(ids)) {
            Long bookingId = (Long) row[0];
            Ticket ticket = (Ticket) row[1];
            map.computeIfAbsent(bookingId, k -> new ArrayList<>()).add(ticket);
        }
        return map;
    }

    private Map<Long, List<BookingCombo>> loadCombosMap(List<Booking> bookings) {
        List<Long> ids = bookings.stream().map(Booking::getId).filter(Objects::nonNull).toList();
        if (ids.isEmpty()) return Map.of();
        Map<Long, List<BookingCombo>> map = new HashMap<>();
        for (Object[] row : bookingRepository.findCombosGroupedByBookingIds(ids)) {
            Long bookingId = (Long) row[0];
            BookingCombo combo = (BookingCombo) row[1];
            map.computeIfAbsent(bookingId, k -> new ArrayList<>()).add(combo);
        }
        return map;
    }

    private Map<Long, Cinema> loadCinemaMap(List<Booking> bookings) {
        Set<Long> cinemaIds = bookings.stream()
                .map(b -> b.getShowtime() != null && b.getShowtime().getHall() != null ? b.getShowtime().getHall().getCinemaId() : null)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (cinemaIds.isEmpty()) return Map.of();
        return cinemaRepository.findAllById(cinemaIds).stream()
                .collect(Collectors.toMap(Cinema::getId, c -> c));
    }

    private User getUserOrThrow(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản."));
    }
}
