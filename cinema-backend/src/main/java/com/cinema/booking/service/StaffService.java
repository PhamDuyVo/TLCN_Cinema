package com.cinema.booking.service;

import com.cinema.booking.dto.BookingDtos.ComboItemRequest;
import com.cinema.booking.dto.SeatStatusEvent;
import com.cinema.booking.dto.StaffDtos.*;
import com.cinema.booking.entity.*;
import com.cinema.booking.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class StaffService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final Set<String> POS_METHODS = Set.of("CASH", "BANK_QR", "CARD");

    private final UserRepository userRepository;
    private final CinemaRepository cinemaRepository;
    private final HallRepository hallRepository;
    private final ShowtimeRepository showtimeRepository;
    private final SeatRepository seatRepository;
    private final ShowtimeSeatRepository showtimeSeatRepository;
    private final TicketRepository ticketRepository;
    private final BookingRepository bookingRepository;
    private final PaymentRepository paymentRepository;
    private final FoodComboRepository foodComboRepository;
    private final CinemaComboAvailabilityRepository cinemaComboAvailabilityRepository;
    private final FoodComboService foodComboService;
    private final PromotionRepository promotionRepository;
    private final HoldService holdService;
    private final EmailService emailService;
    private final ApplicationEventPublisher eventPublisher;

    private record StaffContext(User staff, Cinema cinema) {}

    private StaffContext resolveStaffContext(Long userId, Long optionalCinemaId) {
        if (userId == null) {
            throw new IllegalArgumentException("Authentication required");
        }
        User staff = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản nhân viên"));
        if (staff.getRole() != User.UserRole.STAFF && staff.getRole() != User.UserRole.ADMIN) {
            throw new IllegalArgumentException("Bạn không có quyền truy cập chức năng nhân viên");
        }

        Long targetCinemaId = staff.getCinemaId();
        if (staff.getRole() == User.UserRole.STAFF) {
            if (targetCinemaId == null) {
                throw new IllegalArgumentException("Tài khoản nhân viên chưa được gán cụm rạp");
            }
        } else {
            if (optionalCinemaId != null) {
                targetCinemaId = optionalCinemaId;
            }
            if (targetCinemaId == null) {
                targetCinemaId = cinemaRepository.findByStatus("active").stream()
                        .findFirst()
                        .map(Cinema::getId)
                        .orElseThrow(() -> new IllegalArgumentException("Hệ thống chưa có cụm rạp hoạt động"));
            }
        }

        Long resolvedId = targetCinemaId;
        Cinema cinema = cinemaRepository.findById(resolvedId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cụm rạp ID: " + resolvedId));
        return new StaffContext(staff, cinema);
    }

    private void requireCinemaActive(Cinema cinema) {
        if (cinema == null || !"active".equalsIgnoreCase(cinema.getStatus())) {
            throw new IllegalArgumentException("Admin đang khóa rạp, hãy đợi thông báo mới nhất.");
        }
    }

    @Transactional(readOnly = true)
    public StaffProfileDto getProfile(Long userId, Long cinemaId) {
        StaffContext ctx = resolveStaffContext(userId, cinemaId);
        return StaffProfileDto.builder()
                .staffId(ctx.staff().getId())
                .fullName(ctx.staff().getFullName())
                .email(ctx.staff().getEmail())
                .role(ctx.staff().getRole().name())
                .cinemaId(ctx.cinema().getId())
                .cinemaName(ctx.cinema().getName())
                .cinemaAddress(ctx.cinema().getAddress())
                .cinemaCity(ctx.cinema().getCity())
                .cinemaStatus(ctx.cinema().getStatus())
                .build();
    }

    @Transactional(readOnly = true)
    public List<StaffShowtimeDto> getPosShowtimes(Long userId, String dateStr, String query, Long cinemaId) {
        StaffContext ctx = resolveStaffContext(userId, cinemaId);
        LocalDate targetDate = (dateStr != null && !dateStr.isBlank())
                ? LocalDate.parse(dateStr.trim())
                : LocalDate.now(VIETNAM_ZONE);

        List<Hall> halls = hallRepository.findByCinemaId(ctx.cinema().getId()).stream()
                .filter(h -> "active".equalsIgnoreCase(h.getStatus()))
                .toList();
        if (halls.isEmpty()) {
            return List.of();
        }

        List<Long> hallIds = halls.stream().map(Hall::getId).toList();
        LocalDateTime startOfDay = targetDate.atStartOfDay();
        LocalDateTime endOfDay = targetDate.atTime(LocalTime.MAX);
        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);

        List<Showtime> showtimes = showtimeRepository
                .findByHallIdInAndStartTimeBetweenOrderByStartTimeAsc(hallIds, startOfDay, endOfDay);

        String kw = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";
        Map<Long, Integer> hallActiveSeatCounts = new HashMap<>();

        List<StaffShowtimeDto> result = new ArrayList<>();
        for (Showtime s : showtimes) {
            if (!"scheduled".equalsIgnoreCase(s.getStatus())) {
                continue;
            }
            if (s.getEndTime() != null && !s.getEndTime().isAfter(now)) {
                continue;
            }
            if (!kw.isEmpty()) {
                String title = s.getMovie() != null && s.getMovie().getTitle() != null
                        ? s.getMovie().getTitle().toLowerCase(Locale.ROOT)
                        : "";
                if (!title.contains(kw)) {
                    continue;
                }
            }

            Long hallId = s.getHall().getId();
            int totalSeats = hallActiveSeatCounts.computeIfAbsent(hallId, hid ->
                    (int) seatRepository.findByHallIdOrderBySeatRowAscSeatColAsc(hid).stream()
                            .filter(seat -> "active".equalsIgnoreCase(seat.getStatus()))
                            .count());

            Set<Long> bookedIds = ticketRepository.findByShowtimeId(s.getId()).stream()
                    .filter(HoldService::activeTicket)
                    .map(t -> t.getSeat().getId())
                    .collect(Collectors.toSet());
            Set<Long> holdingIds = new HashSet<>();
            for (ShowtimeSeat row : showtimeSeatRepository.findByShowtimeId(s.getId())) {
                if ("booked".equalsIgnoreCase(row.getStatus())) {
                    bookedIds.add(row.getSeatId());
                } else if (HoldService.live(row, now) && !bookedIds.contains(row.getSeatId())) {
                    holdingIds.add(row.getSeatId());
                }
            }

            int bookedCount = bookedIds.size();
            int holdingCount = holdingIds.size();
            int availableCount = Math.max(0, totalSeats - bookedCount - holdingCount);

            result.add(StaffShowtimeDto.builder()
                    .id(s.getId())
                    .movieId(s.getMovie() != null ? s.getMovie().getId() : null)
                    .movieTitle(s.getMovie() != null ? s.getMovie().getTitle() : "")
                    .moviePoster(s.getMovie() != null ? s.getMovie().getPosterUrl() : "")
                    .durationMinutes(s.getMovie() != null ? s.getMovie().getDurationMinutes() : null)
                    .hallId(hallId)
                    .hallName(s.getHall().getName())
                    .screenType(s.getHall().getScreenType())
                    .startTime(s.getStartTime())
                    .endTime(s.getEndTime())
                    .basePrice(s.getBasePrice())
                    .status(s.getStatus())
                    .totalSeats(totalSeats)
                    .bookedSeats(bookedCount)
                    .holdingSeats(holdingCount)
                    .availableSeats(availableCount)
                    .build());
        }
        return result;
    }

    @Transactional(readOnly = true)
    public StaffCustomerDto lookupCustomer(String q) {
        if (q == null || q.isBlank()) {
            throw new IllegalArgumentException("Vui lòng nhập SĐT, email hoặc mã thành viên");
        }
        String keyword = q.trim();
        Optional<User> found = userRepository.findByPhone(keyword);
        if (found.isEmpty()) {
            found = userRepository.findByEmail(keyword.toLowerCase(Locale.ROOT));
        }
        if (found.isEmpty()) {
            found = userRepository.findByMemberCode(keyword.toUpperCase(Locale.ROOT));
        }
        if (found.isEmpty()) {
            String lower = keyword.toLowerCase(Locale.ROOT);
            found = userRepository.findAll().stream()
                    .filter(u -> u.getRole() == User.UserRole.CUSTOMER)
                    .filter(u -> lower.equalsIgnoreCase(u.getPhone())
                            || lower.equalsIgnoreCase(u.getEmail())
                            || lower.equalsIgnoreCase(resolveMemberCode(u)))
                    .findFirst();
        }
        User customer = found.orElseThrow(() ->
                new IllegalArgumentException("Không tìm thấy khách hàng thành viên khớp với: " + keyword));

        return StaffCustomerDto.builder()
                .id(customer.getId())
                .fullName(customer.getFullName())
                .email(customer.getEmail())
                .phone(customer.getPhone())
                .memberCode(resolveMemberCode(customer))
                .build();
    }

    public StaffBookingDto createPosBooking(Long staffId, PosCreateBookingRequest req) {
        if (req == null || req.getShowtimeId() == null) {
            throw new IllegalArgumentException("Vui lòng chọn suất chiếu");
        }
        StaffContext ctx = resolveStaffContext(staffId, null);
        requireCinemaActive(ctx.cinema());
        String method = normalizePosMethod(req.getPaymentMethod());

        Showtime show = holdService.lock(req.getShowtimeId());
        if (!"scheduled".equalsIgnoreCase(show.getStatus())
                || show.getHall() == null
                || !"active".equalsIgnoreCase(show.getHall().getStatus())
                || (show.getEndTime() != null && !show.getEndTime().isAfter(LocalDateTime.now(VIETNAM_ZONE)))) {
            throw new IllegalArgumentException("Suất chiếu này không còn mở bán");
        }
        if (!Objects.equals(show.getHall().getCinemaId(), ctx.cinema().getId())) {
            throw new IllegalArgumentException("Suất chiếu không thuộc cụm rạp bạn đang trực");
        }

        List<Seat> selectedSeats = holdService.validateSeats(show, req.getSeatIds(), false);
        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);

        List<ShowtimeSeat> inventoryRows = showtimeSeatRepository.findByShowtimeId(show.getId());
        Set<Long> bookedSeatIds = ticketRepository.findByShowtimeId(show.getId()).stream()
                .filter(HoldService::activeTicket)
                .map(t -> t.getSeat().getId())
                .collect(Collectors.toSet());
        for (ShowtimeSeat row : inventoryRows) {
            if ("booked".equalsIgnoreCase(row.getStatus())) {
                bookedSeatIds.add(row.getSeatId());
            }
        }

        for (Seat seat : selectedSeats) {
            ShowtimeSeat row = inventoryRows.stream()
                    .filter(r -> r.getSeatId().equals(seat.getId()))
                    .findFirst()
                    .orElse(null);
            if (bookedSeatIds.contains(seat.getId())
                    || (row != null && HoldService.live(row, now) && !staffId.equals(row.getHeldByUserId()))) {
                throw new IllegalArgumentException("Ghế " + seat.getSeatNumber() + " vừa được đặt hoặc đang giữ bởi người khác");
            }
        }

        BigDecimal seatAmount = selectedSeats.stream()
                .map(s -> show.getBasePrice().add(s.getSeatType() != null ? s.getSeatType().getSurcharge() : BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal comboAmount = BigDecimal.ZERO;
        List<BookingCombo> bookingCombos = new ArrayList<>();
        Set<Long> seenComboIds = new HashSet<>();
        if (req.getCombos() != null) {
            for (ComboItemRequest item : req.getCombos()) {
                if (item == null || item.getComboId() == null || item.getQuantity() == null
                        || item.getQuantity() < 1 || item.getQuantity() > 99 || !seenComboIds.add(item.getComboId())) {
                    throw new IllegalArgumentException("Số lượng combo không hợp lệ (1-99)");
                }
                FoodCombo combo = foodComboRepository.findById(item.getComboId())
                        .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy combo ID: " + item.getComboId()));
                if (!foodComboService.isComboAvailableAtCinema(combo, ctx.cinema().getId())) {
                    throw new IllegalArgumentException("Combo " + combo.getName() + " hiện đang tạm hết tại rạp này");
                }
                comboAmount = comboAmount.add(combo.getPrice().multiply(BigDecimal.valueOf(item.getQuantity())));
                bookingCombos.add(BookingCombo.builder()
                        .combo(combo)
                        .quantity(item.getQuantity())
                        .unitPrice(combo.getPrice())
                        .build());
            }
        }

        BigDecimal totalAmount = seatAmount.add(comboAmount);
        BigDecimal discountAmount = BigDecimal.ZERO;
        Promotion promo = null;
        if (req.getPromotionCode() != null && !req.getPromotionCode().isBlank()) {
            promo = promotionRepository.lockByCode(req.getPromotionCode().trim().toUpperCase(Locale.ROOT))
                    .orElseThrow(() -> new IllegalArgumentException("Mã khuyến mãi không tồn tại"));
            discountAmount = PromotionService.calculate(promo, totalAmount, now);
        }

        BigDecimal finalAmount = totalAmount.subtract(discountAmount).max(BigDecimal.ZERO);
        BigDecimal cashReceived = null;
        BigDecimal changeAmount = BigDecimal.ZERO;
        if ("CASH".equals(method)) {
            cashReceived = req.getCashReceived() != null ? req.getCashReceived() : finalAmount;
            if (cashReceived.compareTo(finalAmount) < 0) {
                throw new IllegalArgumentException("Số tiền khách đưa chưa đủ để thanh toán");
            }
            changeAmount = cashReceived.subtract(finalAmount);
        }

        User customer = req.getCustomerId() != null
                ? userRepository.findById(req.getCustomerId()).orElse(null)
                : null;
        String customerName = firstNonBlank(req.getCustomerName(), customer != null ? customer.getFullName() : "Khách lẻ tại quầy");
        String customerEmail = firstNonBlank(req.getCustomerEmail(), customer != null ? customer.getEmail() : null);
        String customerPhone = firstNonBlank(req.getCustomerPhone(), customer != null ? customer.getPhone() : null);

        String bookingCode = "POS" + UUID.randomUUID().toString().replace("-", "").substring(0, 15).toUpperCase(Locale.ROOT);
        Booking booking = Booking.builder()
                .bookingCode(bookingCode)
                .userId(customer != null ? customer.getId() : null)
                .showtime(show)
                .promotion(promo)
                .customerName(customerName)
                .customerEmail(customerEmail)
                .customerPhone(customerPhone)
                .seatAmount(seatAmount)
                .comboAmount(comboAmount)
                .discountAmount(discountAmount)
                .finalAmount(finalAmount)
                .paymentMethod(method)
                .saleChannel("pos")
                .status("paid")
                .paidAt(now)
                .createdByStaffId(staffId)
                .build();

        for (Seat seat : selectedSeats) {
            BigDecimal ticketPrice = show.getBasePrice().add(
                    seat.getSeatType() != null ? seat.getSeatType().getSurcharge() : BigDecimal.ZERO);
            booking.getTickets().add(Ticket.builder()
                    .booking(booking)
                    .seat(seat)
                    .showtimeId(show.getId())
                    .ticketCode(UUID.randomUUID().toString())
                    .price(ticketPrice)
                    .status("valid")
                    .build());
        }

        for (BookingCombo combo : bookingCombos) {
            combo.setBooking(booking);
            booking.getCombos().add(combo);
        }

        if (promo != null) {
            promo.setUsedCount((promo.getUsedCount() != null ? promo.getUsedCount() : 0) + 1);
            promotionRepository.save(promo);
        }

        Booking saved = bookingRepository.saveAndFlush(booking);

        paymentRepository.save(Payment.builder()
                .bookingId(saved.getId())
                .txnRef("POS-" + bookingCode)
                .amount(finalAmount)
                .paymentMethod(method)
                .status("SUCCESS")
                .paidAt(now)
                .build());

        List<Long> selectedIds = selectedSeats.stream().map(Seat::getId).toList();
        for (Long seatId : selectedIds) {
            ShowtimeSeat row = inventoryRows.stream()
                    .filter(r -> r.getSeatId().equals(seatId))
                    .findFirst()
                    .orElseGet(ShowtimeSeat::new);
            row.setShowtimeId(show.getId());
            row.setSeatId(seatId);
            row.setStatus("booked");
            row.setHeldByUserId(null);
            row.setHoldExpiresAt(null);
            showtimeSeatRepository.save(row);
        }

        if (eventPublisher != null && !selectedIds.isEmpty()) {
            eventPublisher.publishEvent(new SeatStatusEvent(show.getId(), selectedIds, "BOOKED", staffId, null));
        }

        if (customerEmail != null && !customerEmail.isBlank()) {
            String movieTitle = show.getMovie() != null ? show.getMovie().getTitle() : "";
            String showInfo = ctx.cinema().getName() + " · " + show.getHall().getName()
                    + " (" + show.getStartTime().format(TIME_FMT) + ")";
            String seatNames = selectedSeats.stream().map(Seat::getSeatNumber).collect(Collectors.joining(", "));
            emailService.sendTicketEmail(customerEmail, saved.getBookingCode(), movieTitle, showInfo, seatNames, finalAmount.toPlainString());
        }

        return mapBookingToDto(saved, method, cashReceived, changeAmount, Set.of());
    }

    @Transactional(readOnly = true)
    public CheckInInspectDto inspectCheckIn(Long staffId, String rawCode) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        if (rawCode == null || rawCode.isBlank()) {
            return CheckInInspectDto.builder()
                    .valid(false)
                    .resultCode("NOT_FOUND")
                    .message("Vui lòng nhập hoặc quét mã vé / mã đặt chỗ.")
                    .tickets(List.of())
                    .build();
        }
        String code = rawCode.trim();

        Optional<Ticket> ticketOpt = ticketRepository.findByTicketCode(code);
        Booking booking = null;
        Long matchedTicketId = null;

        if (ticketOpt.isPresent()) {
            Ticket matched = ticketOpt.get();
            matchedTicketId = matched.getId();
            booking = matched.getBooking();
        } else {
            booking = bookingRepository.findByBookingCode(code.toUpperCase(Locale.ROOT))
                    .or(() -> bookingRepository.findByBookingCode(code))
                    .orElse(null);
        }

        if (booking == null) {
            return CheckInInspectDto.builder()
                    .valid(false)
                    .resultCode("NOT_FOUND")
                    .message("Không tìm thấy vé hoặc đơn đặt chỗ với mã: " + code)
                    .tickets(List.of())
                    .build();
        }

        Set<Long> matchedIds = matchedTicketId != null ? Set.of(matchedTicketId) : Set.of();
        StaffBookingDto bookingDto = mapBookingToDto(booking, resolvePaymentMethod(booking), null, null, matchedIds);

        Long bookingCinemaId = booking.getShowtime() != null && booking.getShowtime().getHall() != null
                ? booking.getShowtime().getHall().getCinemaId()
                : null;
        if (!Objects.equals(bookingCinemaId, ctx.cinema().getId())) {
            return CheckInInspectDto.builder()
                    .valid(false)
                    .resultCode("WRONG_CINEMA")
                    .message("Vé này thuộc cụm rạp khác (" + bookingDto.getCinemaName() + "), không thể soát tại " + ctx.cinema().getName() + ".")
                    .booking(bookingDto)
                    .tickets(bookingDto.getTickets())
                    .build();
        }

        String bStatus = booking.getStatus() != null ? booking.getStatus().toUpperCase(Locale.ROOT) : "";
        if ("CANCELLED".equals(bStatus) || "EXPIRED".equals(bStatus) || "REFUNDED".equals(bStatus)) {
            return CheckInInspectDto.builder()
                    .valid(false)
                    .resultCode("CANCELLED")
                    .message("Đơn đặt vé này đã bị hủy hoặc hết hạn (" + bStatus + ").")
                    .booking(bookingDto)
                    .tickets(bookingDto.getTickets())
                    .build();
        }

        if (!"PAID".equals(bStatus)) {
            return CheckInInspectDto.builder()
                    .valid(false)
                    .resultCode("UNPAID")
                    .message("Đơn đặt vé chưa thanh toán. Vui lòng thu tiền tại quầy trước khi cho khách vào phòng chiếu.")
                    .booking(bookingDto)
                    .tickets(bookingDto.getTickets())
                    .build();
        }

        if (matchedTicketId != null) {
            final Long finalMatchedTicketId = matchedTicketId;
            StaffTicketDto targetTicket = bookingDto.getTickets().stream()
                    .filter(t -> finalMatchedTicketId.equals(t.getId()))
                    .findFirst()
                    .orElse(null);
            if (targetTicket != null && isTicketCheckedIn(targetTicket)) {
                return CheckInInspectDto.builder()
                        .valid(false)
                        .resultCode("ALREADY_USED")
                        .message(buildAlreadyUsedMessage(targetTicket))
                        .booking(bookingDto)
                        .tickets(bookingDto.getTickets())
                        .build();
            }
        } else {
            boolean allUsed = !bookingDto.getTickets().isEmpty()
                    && bookingDto.getTickets().stream().allMatch(this::isTicketCheckedIn);
            if (allUsed) {
                StaffTicketDto first = bookingDto.getTickets().get(0);
                return CheckInInspectDto.builder()
                        .valid(false)
                        .resultCode("ALREADY_USED")
                        .message("Toàn bộ vé trong đơn này đã được soát vào rạp" +
                                (first.getCheckedInAt() != null ? " lúc " + first.getCheckedInAt().format(TIME_FMT) : "") + ".")
                        .booking(bookingDto)
                        .tickets(bookingDto.getTickets())
                        .build();
            }
        }

        return CheckInInspectDto.builder()
                .valid(true)
                .resultCode("VALID")
                .message("Vé hợp lệ! Sẵn sàng xác nhận vào rạp.")
                .booking(bookingDto)
                .tickets(bookingDto.getTickets())
                .build();
    }

    public CheckInInspectDto confirmCheckIn(Long staffId, CheckInConfirmRequest req) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        if (req == null || req.getTicketIds() == null || req.getTicketIds().isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn ít nhất 1 vé để soát vào rạp");
        }

        List<Ticket> tickets = ticketRepository.findAllById(req.getTicketIds());
        if (tickets.size() != new HashSet<>(req.getTicketIds()).size()) {
            throw new IllegalArgumentException("Có vé không tồn tại trong hệ thống");
        }

        Booking booking = tickets.get(0).getBooking();
        for (Ticket t : tickets) {
            if (!Objects.equals(t.getBooking().getId(), booking.getId())) {
                throw new IllegalArgumentException("Các vé được chọn phải thuộc cùng một đơn đặt vé");
            }
        }

        Long bookingCinemaId = booking.getShowtime() != null && booking.getShowtime().getHall() != null
                ? booking.getShowtime().getHall().getCinemaId()
                : null;
        if (!Objects.equals(bookingCinemaId, ctx.cinema().getId())) {
            throw new IllegalArgumentException("Vé không thuộc cụm rạp bạn đang trực");
        }
        if (!"PAID".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalArgumentException("Đơn đặt vé chưa thanh toán, không thể check-in");
        }

        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        for (Ticket t : tickets) {
            if (t.getCheckedInAt() != null || "used".equalsIgnoreCase(t.getStatus()) || "cancelled".equalsIgnoreCase(t.getStatus())) {
                String staffName = resolveStaffName(t.getCheckedInBy());
                String timeText = t.getCheckedInAt() != null ? t.getCheckedInAt().format(TIME_FMT) : "trước đó";
                throw new IllegalArgumentException(
                        "Ghế " + (t.getSeat() != null ? t.getSeat().getSeatNumber() : t.getTicketCode())
                                + " đã được soát lúc " + timeText
                                + (staffName != null ? " bởi " + staffName : ""));
            }
        }

        for (Ticket t : tickets) {
            t.setStatus("used");
            t.setCheckedInAt(now);
            t.setCheckedInBy(staffId);
            ticketRepository.save(t);
        }

        Set<Long> matchedIds = tickets.stream().map(Ticket::getId).collect(Collectors.toSet());
        StaffBookingDto bookingDto = mapBookingToDto(booking, resolvePaymentMethod(booking), null, null, matchedIds);
        return CheckInInspectDto.builder()
                .valid(true)
                .resultCode("VALID")
                .message("Đã check-in thành công " + tickets.size() + " vé vào phòng chiếu!")
                .booking(bookingDto)
                .tickets(bookingDto.getTickets())
                .build();
    }

    @Transactional(readOnly = true)
    public List<StaffBookingDto> searchBookings(Long staffId, String q) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        String kw = q != null ? q.trim().toLowerCase(Locale.ROOT) : "";

        List<Booking> all = bookingRepository.findByCinemaIdOrderByCreatedAtDesc(ctx.cinema().getId());
        List<Booking> cinemaBookings = all.stream()
                .filter(b -> kw.isEmpty() || matchesQuery(b, kw))
                .limit(50)
                .toList();

        Map<Long, String> paymentMethodMap = loadPaymentMethods(cinemaBookings);
        return cinemaBookings.stream()
                .map(b -> mapBookingToDto(b, paymentMethodMap.getOrDefault(b.getId(), b.getPaymentMethod()), null, null, Set.of()))
                .toList();
    }

    public StaffBookingDto confirmCounterPayment(Long staffId, Long bookingId, CounterPaymentRequest req) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt vé"));

        Long bookingCinemaId = booking.getShowtime() != null && booking.getShowtime().getHall() != null
                ? booking.getShowtime().getHall().getCinemaId()
                : null;
        if (!Objects.equals(bookingCinemaId, ctx.cinema().getId())) {
            throw new IllegalArgumentException("Đơn đặt vé không thuộc cụm rạp của bạn");
        }
        requireCinemaActive(ctx.cinema());
        String status = booking.getStatus() != null ? booking.getStatus().toUpperCase(Locale.ROOT) : "";
        if (!"PENDING_PAYMENT".equals(status) && !"PENDING".equals(status)) {
            throw new IllegalArgumentException("Chỉ có thể thu tiền cho đơn đang chờ thanh toán (hiện tại: " + status + ")");
        }

        String method = normalizePosMethod(req != null ? req.getPaymentMethod() : "CASH");
        BigDecimal finalAmount = booking.getFinalAmount() != null ? booking.getFinalAmount() : BigDecimal.ZERO;
        BigDecimal cashReceived = null;
        BigDecimal changeAmount = BigDecimal.ZERO;
        if ("CASH".equals(method)) {
            cashReceived = (req != null && req.getCashReceived() != null) ? req.getCashReceived() : finalAmount;
            if (cashReceived.compareTo(finalAmount) < 0) {
                throw new IllegalArgumentException("Số tiền khách đưa chưa đủ để thanh toán");
            }
            changeAmount = cashReceived.subtract(finalAmount);
        }

        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        booking.setStatus("paid");
        booking.setPaidAt(now);
        booking.setPaymentMethod(method);
        if (booking.getCreatedByStaffId() == null) {
            booking.setCreatedByStaffId(staffId);
        }
        if (booking.getTickets() != null) {
            for (Ticket t : booking.getTickets()) {
                if (!"used".equalsIgnoreCase(t.getStatus())) {
                    t.setStatus("valid");
                }
            }
        }
        bookingRepository.save(booking);

        Payment payment = paymentRepository.findByBookingId(booking.getId()).orElse(null);
        if (payment == null) {
            payment = Payment.builder()
                    .bookingId(booking.getId())
                    .txnRef("POS-COUNTER-" + booking.getBookingCode())
                    .amount(finalAmount)
                    .paymentMethod(method)
                    .status("SUCCESS")
                    .paidAt(now)
                    .build();
        } else {
            payment.setPaymentMethod(method);
            payment.setStatus("SUCCESS");
            payment.setPaidAt(now);
        }
        paymentRepository.save(payment);

        if (booking.getShowtime() != null && booking.getTickets() != null) {
            Long showtimeId = booking.getShowtime().getId();
            List<Long> seatIds = booking.getTickets().stream()
                    .filter(t -> t.getSeat() != null)
                    .map(t -> t.getSeat().getId())
                    .toList();
            if (!seatIds.isEmpty()) {
                List<ShowtimeSeat> rows = showtimeSeatRepository.findByShowtimeId(showtimeId);
                for (Long seatId : seatIds) {
                    ShowtimeSeat row = rows.stream()
                            .filter(r -> r.getSeatId().equals(seatId))
                            .findFirst()
                            .orElseGet(ShowtimeSeat::new);
                    row.setShowtimeId(showtimeId);
                    row.setSeatId(seatId);
                    row.setStatus("booked");
                    row.setHeldByUserId(null);
                    row.setHoldExpiresAt(null);
                    showtimeSeatRepository.save(row);
                }
                if (eventPublisher != null) {
                    eventPublisher.publishEvent(new SeatStatusEvent(showtimeId, seatIds, "BOOKED", staffId, null));
                }
            }
        }

        String targetEmail = resolveBookingEmail(booking);
        if (targetEmail != null && !targetEmail.isBlank()) {
            sendBookingEmailInternal(booking, targetEmail);
        }

        return mapBookingToDto(booking, method, cashReceived, changeAmount, Set.of());
    }

    @Transactional(readOnly = true)
    public List<FoodCombo> getPosCombos(Long userId, Long cinemaId) {
        StaffContext ctx = resolveStaffContext(userId, cinemaId);
        Long resolvedCinemaId = ctx.cinema().getId();
        Map<Long, Boolean> cinemaOverrides = cinemaComboAvailabilityRepository.findByCinemaId(resolvedCinemaId).stream()
                .collect(Collectors.toMap(
                        CinemaComboAvailability::getComboId,
                        row -> Boolean.TRUE.equals(row.getIsAvailable()),
                        (a, b) -> b));

        return foodComboRepository.findAll().stream()
                .filter(c -> !"deleted".equalsIgnoreCase(c.getStatus()))
                .map(c -> {
                    boolean globalAvail = "active".equalsIgnoreCase(c.getStatus()) && Boolean.TRUE.equals(c.getIsAvailable());
                    boolean effectiveAvail = globalAvail && cinemaOverrides.getOrDefault(c.getId(), true);
                    return FoodCombo.builder()
                            .id(c.getId())
                            .name(c.getName())
                            .description(c.getDescription())
                            .category(c.getCategory())
                            .price(c.getPrice())
                            .imageUrl(c.getImageUrl())
                            .isAvailable(effectiveAvail)
                            .status(c.getStatus())
                            .build();
                })
                .toList();
    }

    public FoodCombo togglePosComboAvailability(Long userId, Long comboId, Boolean requestedAvailable, Long cinemaId) {
        StaffContext ctx = resolveStaffContext(userId, cinemaId);
        requireCinemaActive(ctx.cinema());

        FoodCombo combo = foodComboRepository.findById(comboId)
                .orElseThrow(() -> new IllegalArgumentException("Combo không tồn tại"));

        boolean globalAvail = "active".equalsIgnoreCase(combo.getStatus()) && Boolean.TRUE.equals(combo.getIsAvailable());
        Long resolvedCinemaId = ctx.cinema().getId();
        CinemaComboAvailability record = cinemaComboAvailabilityRepository
                .findByCinemaIdAndComboId(resolvedCinemaId, comboId)
                .orElseGet(() -> CinemaComboAvailability.builder()
                        .cinemaId(resolvedCinemaId)
                        .comboId(comboId)
                        .isAvailable(true)
                        .build());

        boolean currentEffective = globalAvail && Boolean.TRUE.equals(record.getIsAvailable());
        boolean nextAvailable = requestedAvailable != null ? requestedAvailable : !currentEffective;

        if (nextAvailable && !globalAvail) {
            throw new IllegalArgumentException("Combo này đang bị Admin khóa trên toàn hệ thống, không thể mở bán.");
        }

        record.setIsAvailable(nextAvailable);
        cinemaComboAvailabilityRepository.save(record);

        return FoodCombo.builder()
                .id(combo.getId())
                .name(combo.getName())
                .description(combo.getDescription())
                .category(combo.getCategory())
                .price(combo.getPrice())
                .imageUrl(combo.getImageUrl())
                .isAvailable(nextAvailable)
                .status(combo.getStatus())
                .build();
    }

    public StaffBookingDto deliverCombos(Long staffId, Long bookingId) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        requireCinemaActive(ctx.cinema());
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt vé"));

        Long bookingCinemaId = booking.getShowtime() != null && booking.getShowtime().getHall() != null
                ? booking.getShowtime().getHall().getCinemaId()
                : null;
        if (!Objects.equals(bookingCinemaId, ctx.cinema().getId())) {
            throw new IllegalArgumentException("Đơn đặt vé không thuộc cụm rạp của bạn");
        }
        if (!"PAID".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalArgumentException("Đơn hàng chưa thanh toán, chưa thể giao bắp nước");
        }
        if (booking.getCombos() == null || booking.getCombos().isEmpty()) {
            throw new IllegalArgumentException("Đơn hàng này không có combo bắp nước");
        }
        boolean anyUndelivered = booking.getCombos().stream().anyMatch(c -> c.getDeliveredAt() == null);
        if (!anyUndelivered) {
            throw new IllegalArgumentException("Combo trong đơn này đã được giao trước đó");
        }

        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        for (BookingCombo combo : booking.getCombos()) {
            if (combo.getDeliveredAt() == null) {
                combo.setDeliveredAt(now);
                combo.setDeliveredByStaffId(staffId);
            }
        }
        bookingRepository.save(booking);
        return mapBookingToDto(booking, resolvePaymentMethod(booking), null, null, Set.of());
    }

    public void resendTicketEmail(Long staffId, Long bookingId, String overrideEmail) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt vé"));

        Long bookingCinemaId = booking.getShowtime() != null && booking.getShowtime().getHall() != null
                ? booking.getShowtime().getHall().getCinemaId()
                : null;
        if (!Objects.equals(bookingCinemaId, ctx.cinema().getId())) {
            throw new IllegalArgumentException("Đơn đặt vé không thuộc cụm rạp của bạn");
        }
        if (!"PAID".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalArgumentException("Chỉ gửi vé điện tử cho đơn đã thanh toán");
        }

        String targetEmail = (overrideEmail != null && !overrideEmail.isBlank())
                ? overrideEmail.trim()
                : resolveBookingEmail(booking);
        if (targetEmail == null || targetEmail.isBlank()) {
            throw new IllegalArgumentException("Đơn hàng chưa có email khách hàng để gửi lại vé");
        }
        sendBookingEmailInternal(booking, targetEmail);
    }

    @Transactional(readOnly = true)
    public ShiftSummaryDto getShiftSummary(Long staffId, String dateStr) {
        StaffContext ctx = resolveStaffContext(staffId, null);
        LocalDate targetDate = (dateStr != null && !dateStr.isBlank())
                ? LocalDate.parse(dateStr.trim())
                : LocalDate.now(VIETNAM_ZONE);
        LocalDateTime start = targetDate.atStartOfDay();
        LocalDateTime end = targetDate.atTime(LocalTime.MAX);

        List<Booking> staffBookings = bookingRepository
                .findStaffShiftBookings(staffId, start, end)
                .stream()
                .filter(b -> "PAID".equalsIgnoreCase(b.getStatus()))
                .toList();

        Map<Long, String> paymentMethods = loadPaymentMethods(staffBookings);

        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal cashRevenue = BigDecimal.ZERO;
        BigDecimal bankQrRevenue = BigDecimal.ZERO;
        BigDecimal cardRevenue = BigDecimal.ZERO;
        int totalTicketsSold = 0;
        int totalCombosSold = 0;

        for (Booking b : staffBookings) {
            BigDecimal amount = b.getFinalAmount() != null ? b.getFinalAmount() : BigDecimal.ZERO;
            totalRevenue = totalRevenue.add(amount);
            String method = paymentMethods.getOrDefault(b.getId(), b.getPaymentMethod());
            if ("BANK_QR".equalsIgnoreCase(method)) {
                bankQrRevenue = bankQrRevenue.add(amount);
            } else if ("CARD".equalsIgnoreCase(method)) {
                cardRevenue = cardRevenue.add(amount);
            } else {
                cashRevenue = cashRevenue.add(amount);
            }
            if (b.getTickets() != null) {
                totalTicketsSold += (int) b.getTickets().stream()
                        .filter(t -> !"cancelled".equalsIgnoreCase(t.getStatus()))
                        .count();
            }
            if (b.getCombos() != null) {
                totalCombosSold += b.getCombos().stream()
                        .mapToInt(c -> c.getQuantity() != null ? c.getQuantity() : 0)
                        .sum();
            }
        }

        int checkedInCount = (int) ticketRepository.countByCheckedInByAndCheckedInAtBetween(staffId, start, end);

        List<StaffBookingDto> recent = staffBookings.stream()
                .limit(20)
                .map(b -> mapBookingToDto(b, paymentMethods.getOrDefault(b.getId(), b.getPaymentMethod()), null, null, Set.of()))
                .toList();

        return ShiftSummaryDto.builder()
                .date(targetDate.toString())
                .staffId(staffId)
                .staffName(ctx.staff().getFullName())
                .cinemaId(ctx.cinema().getId())
                .cinemaName(ctx.cinema().getName())
                .totalBookings(staffBookings.size())
                .totalTicketsSold(totalTicketsSold)
                .totalCombosSold(totalCombosSold)
                .checkedInTickets(checkedInCount)
                .totalRevenue(totalRevenue)
                .cashRevenue(cashRevenue)
                .bankQrRevenue(bankQrRevenue)
                .cardRevenue(cardRevenue)
                .recentBookings(recent)
                .build();
    }

    private String normalizePosMethod(String raw) {
        String method = raw != null ? raw.trim().toUpperCase(Locale.ROOT) : "CASH";
        if (!POS_METHODS.contains(method)) {
            throw new IllegalArgumentException("Phương thức thanh toán POS không hợp lệ: " + raw);
        }
        return method;
    }

    private boolean matchesQuery(Booking b, String kw) {
        if (b.getBookingCode() != null && b.getBookingCode().toLowerCase(Locale.ROOT).contains(kw)) return true;
        if (b.getCustomerPhone() != null && b.getCustomerPhone().toLowerCase(Locale.ROOT).contains(kw)) return true;
        if (b.getCustomerEmail() != null && b.getCustomerEmail().toLowerCase(Locale.ROOT).contains(kw)) return true;
        if (b.getCustomerName() != null && b.getCustomerName().toLowerCase(Locale.ROOT).contains(kw)) return true;
        if (b.getTickets() != null && b.getTickets().stream().anyMatch(
                t -> t.getTicketCode() != null && t.getTicketCode().toLowerCase(Locale.ROOT).contains(kw))) {
            return true;
        }
        if (b.getUserId() != null) {
            User customer = userRepository.findById(b.getUserId()).orElse(null);
            if (customer != null) {
                if (customer.getPhone() != null && customer.getPhone().toLowerCase(Locale.ROOT).contains(kw)) return true;
                if (customer.getEmail() != null && customer.getEmail().toLowerCase(Locale.ROOT).contains(kw)) return true;
                String mc = resolveMemberCode(customer);
                if (mc != null && mc.toLowerCase(Locale.ROOT).contains(kw)) return true;
            }
        }
        return false;
    }

    private Map<Long, String> loadPaymentMethods(List<Booking> bookings) {
        if (bookings.isEmpty()) return Map.of();
        List<Long> ids = bookings.stream().map(Booking::getId).toList();
        return paymentRepository.findByBookingIdIn(ids).stream()
                .collect(Collectors.toMap(
                        Payment::getBookingId,
                        Payment::getPaymentMethod,
                        (a, b) -> b));
    }

    private String resolvePaymentMethod(Booking booking) {
        return paymentRepository.findByBookingId(booking.getId())
                .map(Payment::getPaymentMethod)
                .orElse(booking.getPaymentMethod());
    }

    private String resolveBookingEmail(Booking booking) {
        if (booking.getCustomerEmail() != null && !booking.getCustomerEmail().isBlank()) {
            return booking.getCustomerEmail();
        }
        if (booking.getUserId() != null) {
            return userRepository.findById(booking.getUserId()).map(User::getEmail).orElse(null);
        }
        return null;
    }

    private void sendBookingEmailInternal(Booking booking, String targetEmail) {
        Showtime show = booking.getShowtime();
        String movieTitle = show != null && show.getMovie() != null ? show.getMovie().getTitle() : "";
        String cinemaName = "";
        String hallName = "";
        if (show != null && show.getHall() != null) {
            hallName = show.getHall().getName();
            if (show.getHall().getCinemaId() != null) {
                cinemaName = cinemaRepository.findById(show.getHall().getCinemaId()).map(Cinema::getName).orElse("");
            }
        }
        String showInfo = cinemaName + " · " + hallName
                + (show != null && show.getStartTime() != null ? " (" + show.getStartTime().format(TIME_FMT) + ")" : "");
        String seats = booking.getTickets() == null ? "" : booking.getTickets().stream()
                .filter(t -> t.getSeat() != null)
                .map(t -> t.getSeat().getSeatNumber())
                .collect(Collectors.joining(", "));
        String amount = booking.getFinalAmount() != null ? booking.getFinalAmount().toPlainString() : "0";
        emailService.sendTicketEmail(targetEmail, booking.getBookingCode(), movieTitle, showInfo, seats, amount);
    }

    private boolean isTicketCheckedIn(StaffTicketDto ticket) {
        return ticket.getCheckedInAt() != null || "USED".equalsIgnoreCase(ticket.getStatus());
    }

    private String buildAlreadyUsedMessage(StaffTicketDto t) {
        String seatLabel = t.getSeatNumber() != null ? "Ghế " + t.getSeatNumber() : "Vé " + t.getTicketCode();
        String at = t.getCheckedInAt() != null ? " lúc " + t.getCheckedInAt().format(TIME_FMT) : "";
        String by = t.getCheckedInByStaffName() != null ? " bởi NV " + t.getCheckedInByStaffName() : "";
        return seatLabel + " đã được sử dụng (check-in" + at + by + "). Cảnh báo quét trùng!";
    }

    private String resolveStaffName(Long staffId) {
        if (staffId == null) return null;
        return userRepository.findById(staffId).map(User::getFullName).orElse("NV #" + staffId);
    }

    private String resolveMemberCode(User user) {
        if (user.getMemberCode() != null && !user.getMemberCode().isBlank()) {
            return user.getMemberCode();
        }
        return user.getId() != null ? String.format("UTE-CIN-%06d", user.getId() + 100000L) : null;
    }

    private String firstNonBlank(String primary, String fallback) {
        return (primary != null && !primary.isBlank()) ? primary.trim() : fallback;
    }

    private StaffBookingDto mapBookingToDto(
            Booking b,
            String paymentMethod,
            BigDecimal cashReceived,
            BigDecimal changeAmount,
            Set<Long> matchedTicketIds
    ) {
        Showtime s = b.getShowtime();
        Long cinemaId = null;
        String cinemaName = "";
        String hallName = "";
        String screenType = "";
        if (s != null && s.getHall() != null) {
            hallName = s.getHall().getName();
            screenType = s.getHall().getScreenType();
            cinemaId = s.getHall().getCinemaId();
            if (cinemaId != null) {
                cinemaName = cinemaRepository.findById(cinemaId).map(Cinema::getName).orElse("");
            }
        }

        boolean isPaid = "PAID".equalsIgnoreCase(b.getStatus());
        Set<Long> staffIds = new HashSet<>();
        if (b.getCreatedByStaffId() != null) staffIds.add(b.getCreatedByStaffId());
        if (b.getTickets() != null) {
            b.getTickets().stream().map(Ticket::getCheckedInBy).filter(Objects::nonNull).forEach(staffIds::add);
        }
        Map<Long, User> staffMap = staffIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(staffIds).stream().collect(Collectors.toMap(User::getId, Function.identity()));

        List<StaffTicketDto> ticketDtos = b.getTickets() == null ? List.of() : b.getTickets().stream().map(t -> {
            Seat seat = t.getSeat();
            User checker = t.getCheckedInBy() != null ? staffMap.get(t.getCheckedInBy()) : null;
            String ticketStatus = "cancelled".equalsIgnoreCase(t.getStatus())
                    ? "CANCELLED"
                    : (t.getCheckedInAt() != null || "used".equalsIgnoreCase(t.getStatus()))
                    ? "USED"
                    : "VALID";
            return StaffTicketDto.builder()
                    .id(t.getId())
                    .ticketCode(t.getTicketCode())
                    .qrPayload(isPaid && "VALID".equals(ticketStatus) ? t.getTicketCode() : null)
                    .seatId(seat != null ? seat.getId() : null)
                    .seatNumber(seat != null ? seat.getSeatNumber() : "")
                    .seatRow(seat != null ? seat.getSeatRow() : "")
                    .seatCol(seat != null ? seat.getSeatCol() : null)
                    .seatType(seat != null && seat.getSeatType() != null ? seat.getSeatType().getName() : "standard")
                    .price(t.getPrice())
                    .status(ticketStatus)
                    .checkedInAt(t.getCheckedInAt())
                    .checkedInByStaffId(t.getCheckedInBy())
                    .checkedInByStaffName(checker != null ? checker.getFullName() : null)
                    .matched(matchedTicketIds.contains(t.getId()))
                    .build();
        }).toList();

        List<StaffComboItemDto> comboDtos = b.getCombos() == null ? List.of() : b.getCombos().stream().map(c -> {
            BigDecimal unit = c.getUnitPrice() != null ? c.getUnitPrice() : BigDecimal.ZERO;
            int qty = c.getQuantity() != null ? c.getQuantity() : 0;
            return StaffComboItemDto.builder()
                    .id(c.getId())
                    .comboId(c.getCombo() != null ? c.getCombo().getId() : null)
                    .comboName(c.getCombo() != null ? c.getCombo().getName() : "")
                    .quantity(qty)
                    .unitPrice(unit)
                    .subtotal(unit.multiply(BigDecimal.valueOf(qty)))
                    .deliveredAt(c.getDeliveredAt())
                    .deliveredByStaffId(c.getDeliveredByStaffId())
                    .build();
        }).toList();

        User creator = b.getCreatedByStaffId() != null ? staffMap.get(b.getCreatedByStaffId()) : null;
        return StaffBookingDto.builder()
                .id(b.getId())
                .bookingCode(b.getBookingCode())
                .status(b.getStatus() != null ? b.getStatus().toUpperCase(Locale.ROOT) : "")
                .movieTitle(s != null && s.getMovie() != null ? s.getMovie().getTitle() : "")
                .moviePoster(s != null && s.getMovie() != null ? s.getMovie().getPosterUrl() : "")
                .cinemaId(cinemaId)
                .cinemaName(cinemaName)
                .hallName(hallName)
                .screenType(screenType)
                .startTime(s != null ? s.getStartTime() : null)
                .customerName(b.getCustomerName())
                .customerEmail(b.getCustomerEmail())
                .customerPhone(b.getCustomerPhone())
                .seatAmount(b.getSeatAmount())
                .comboAmount(b.getComboAmount())
                .discountAmount(b.getDiscountAmount())
                .finalAmount(b.getFinalAmount())
                .promotionCode(b.getPromotion() != null ? b.getPromotion().getCode() : null)
                .paymentMethod(paymentMethod)
                .cashReceived(cashReceived)
                .changeAmount(changeAmount)
                .createdByStaffId(b.getCreatedByStaffId())
                .createdByStaffName(creator != null ? creator.getFullName() : null)
                .createdAt(b.getCreatedAt())
                .tickets(ticketDtos)
                .combos(comboDtos)
                .build();
    }
}
