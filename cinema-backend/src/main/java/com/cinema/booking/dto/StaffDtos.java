package com.cinema.booking.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public class StaffDtos {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffProfileDto {
        private Long staffId;
        private String fullName;
        private String email;
        private String role;
        private Long cinemaId;
        private String cinemaName;
        private String cinemaAddress;
        private String cinemaCity;
        private String cinemaStatus;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffShowtimeDto {
        private Long id;
        private Long movieId;
        private String movieTitle;
        private String moviePoster;
        private Integer durationMinutes;
        private Long hallId;
        private String hallName;
        private String screenType;
        private LocalDateTime startTime;
        private LocalDateTime endTime;
        private BigDecimal basePrice;
        private String status;
        private int totalSeats;
        private int bookedSeats;
        private int holdingSeats;
        private int availableSeats;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffCustomerDto {
        private Long id;
        private String fullName;
        private String email;
        private String phone;
        private String memberCode;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PosCreateBookingRequest {
        private Long showtimeId;
        private List<Long> seatIds;
        private List<BookingDtos.ComboItemRequest> combos;
        private String promotionCode;
        private Long customerId;
        private String customerName;
        private String customerEmail;
        private String customerPhone;
        private String paymentMethod; // CASH | BANK_QR | CARD
        private BigDecimal cashReceived;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CounterPaymentRequest {
        private String paymentMethod; // CASH | BANK_QR | CARD
        private BigDecimal cashReceived;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CheckInConfirmRequest {
        private List<Long> ticketIds;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResendEmailRequest {
        private String email;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffTicketDto {
        private Long id;
        private String ticketCode;
        private String qrPayload;
        private Long seatId;
        private String seatNumber;
        private String seatRow;
        private Integer seatCol;
        private String seatType;
        private BigDecimal price;
        private String status;
        private LocalDateTime checkedInAt;
        private Long checkedInByStaffId;
        private String checkedInByStaffName;
        private boolean matched;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffComboItemDto {
        private Long id;
        private Long comboId;
        private String comboName;
        private Integer quantity;
        private BigDecimal unitPrice;
        private BigDecimal subtotal;
        private LocalDateTime deliveredAt;
        private Long deliveredByStaffId;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StaffBookingDto {
        private Long id;
        private String bookingCode;
        private String status;
        private String movieTitle;
        private String moviePoster;
        private Long cinemaId;
        private String cinemaName;
        private String hallName;
        private String screenType;
        private LocalDateTime startTime;
        private String customerName;
        private String customerEmail;
        private String customerPhone;
        private BigDecimal seatAmount;
        private BigDecimal comboAmount;
        private BigDecimal discountAmount;
        private BigDecimal finalAmount;
        private String promotionCode;
        private String paymentMethod;
        private BigDecimal cashReceived;
        private BigDecimal changeAmount;
        private Long createdByStaffId;
        private String createdByStaffName;
        private LocalDateTime createdAt;
        private List<StaffTicketDto> tickets;
        private List<StaffComboItemDto> combos;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CheckInInspectDto {
        private boolean valid;
        private String resultCode; // VALID | ALREADY_USED | WRONG_CINEMA | UNPAID | CANCELLED | NOT_FOUND
        private String message;
        private StaffBookingDto booking;
        private List<StaffTicketDto> tickets;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ShiftSummaryDto {
        private String date;
        private Long staffId;
        private String staffName;
        private Long cinemaId;
        private String cinemaName;
        private int totalBookings;
        private int totalTicketsSold;
        private int totalCombosSold;
        private int checkedInTickets;
        private BigDecimal totalRevenue;
        private BigDecimal cashRevenue;
        private BigDecimal bankQrRevenue;
        private BigDecimal cardRevenue;
        private List<StaffBookingDto> recentBookings;
    }
}
