package com.cinema.booking.dto;

import com.cinema.booking.dto.AuthDtos.UserDto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class MyCinemaDtos {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class OverviewResponse {
        private UserDto profile;
        private MemberStats stats;
        private TicketWalletBookingDto nextScreening;
        private List<WatchlistMovieDto> latestWatchlist;
        private List<TicketWalletBookingDto> recentActivity;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class MemberStats {
        private long totalPaidBookings;
        private long totalTickets;
        private long distinctMoviesWatched;
        private long distinctCinemasVisited;
        private BigDecimal totalSpent;
        private long watchlistCount;
        private long upcomingCount;
        private long completedCount;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketWalletBookingDto {
        private Long id;
        private String bookingCode;
        private Long movieId;
        private String movieTitle;
        private String moviePoster;
        private String movieAgeRating;
        private Integer movieDurationMinutes;
        private Long cinemaId;
        private String cinemaName;
        private String cinemaAddress;
        private String hallName;
        private LocalDateTime showtimeStart;
        private List<String> seatNumbers;
        private List<ComboItemDto> combos;
        private BigDecimal totalAmount;
        private BigDecimal discountAmount;
        private BigDecimal finalAmount;
        private String paymentMethod;
        private String status;
        private String timeBucket; // UPCOMING, COMPLETED, PENDING, CANCELLED
        private LocalDateTime expiresAt;
        private LocalDateTime createdAt;
        private List<BookingDtos.TicketDto> tickets;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ComboItemDto {
        private String name;
        private Integer quantity;
        private BigDecimal subtotal;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class WatchlistMovieDto {
        private Long movieId;
        private String title;
        private String originalTitle;
        private String posterUrl;
        private String trailerUrl;
        private String ageRating;
        private Integer durationMinutes;
        private LocalDate releaseDate;
        private String status;
        private List<String> genres;
        private LocalDateTime addedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PassportResponse {
        private int totalStamps;
        private int totalCinemasVisited;
        private List<PassportStampDto> stamps;
        private List<VisitedCinemaDto> visitedCinemas;
        private List<GenreStatDto> favoriteGenres;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PassportStampDto {
        private Long movieId;
        private String movieTitle;
        private String moviePoster;
        private List<String> genres;
        private String cinemaName;
        private String hallName;
        private LocalDateTime showtimeStart;
        private List<String> seatNumbers;
        private String bookingCode;
        private boolean checkedIn;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class VisitedCinemaDto {
        private Long cinemaId;
        private String cinemaName;
        private String city;
        private long visitCount;
        private LocalDateTime lastVisitAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class GenreStatDto {
        private String name;
        private long count;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RecapResponse {
        private boolean hasData;
        private long totalMovies;
        private long totalTickets;
        private long totalScreenings;
        private long totalMinutesWatched;
        private BigDecimal totalSpent;
        private String topGenre;
        private String topCinema;
        private String topTimeSlot;
        private String favoriteSeatRow;
        private LocalDateTime firstScreeningDate;
        private LocalDateTime latestScreeningDate;
        private List<PassportStampDto> highlights;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PasswordOtpRequest {
        private String currentPassword;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PasswordOtpChallengeResponse {
        private int expiresInSeconds;
        private int cooldownSeconds;
        private String maskedEmail;
        private String purpose;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PasswordOtpConfirmRequest {
        @NotBlank(message = "Mã OTP không được để trống")
        @Pattern(regexp = "\\d{6}", message = "Mã OTP phải gồm đúng 6 chữ số")
        private String otpCode;

        @NotBlank(message = "Mật khẩu mới không được để trống")
        @Size(min = 8, message = "Mật khẩu mới phải có ít nhất 8 ký tự")
        private String newPassword;

        private boolean revokeOtherSessions = true;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UserSessionDto {
        private String id;
        private String deviceLabel;
        private String ipAddress;
        private LocalDateTime createdAt;
        private LocalDateTime lastSeenAt;
        private LocalDateTime expiresAt;
        private boolean current;
    }
}
