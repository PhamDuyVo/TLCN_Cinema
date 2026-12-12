package com.cinema.booking.service;

import com.cinema.booking.dto.PaymentDtos.CreatePaymentUrlResponse;
import com.cinema.booking.dto.PaymentDtos.PaymentReturnDto;
import com.cinema.booking.dto.PaymentDtos.RefundPaymentResponse;
import com.cinema.booking.dto.SeatStatusEvent;
import com.cinema.booking.entity.*;
import com.cinema.booking.repository.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class VnPayService {

    private final BookingRepository bookingRepository;
    private final PaymentRepository paymentRepository;
    private final TicketRepository ticketRepository;
    private final ShowtimeSeatRepository showtimeSeatRepository;
    private final PromotionRepository promotionRepository;
    private final EmailService emailService;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    @Value("${app.vnpay.tmn-code:}")
    private String tmnCode;

    @Value("${app.vnpay.hash-secret:}")
    private String hashSecret;

    @Value("${app.vnpay.pay-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
    private String payUrl;

    @Value("${app.vnpay.api-url:https://sandbox.vnpayment.vn/merchant_webapi/api/transaction}")
    private String apiUrl;

    @Value("${app.vnpay.return-url:http://localhost:5000/api/payments/vnpay-return}")
    private String returnUrl;

    private final RestTemplate restTemplate = new RestTemplate();

    private static final DateTimeFormatter VNP_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    /**
     * Tạo URL thanh toán VNPay Sandbox (v2.1.0) kèm chữ ký HMAC-SHA512 cho đơn đặt vé.
     */
    @Transactional
    public CreatePaymentUrlResponse createPaymentUrl(Long userId, String bookingCode, String clientIp) {
        if (bookingCode == null || bookingCode.isBlank()) {
            throw new IllegalArgumentException("Mã đặt vé không được để trống");
        }
        if (tmnCode == null || tmnCode.isBlank() || hashSecret == null || hashSecret.isBlank()) {
            throw new IllegalStateException("Chưa cấu hình VNPAY_TMN_CODE hoặc VNPAY_HASH_SECRET trong .env.local");
        }

        Booking booking = bookingRepository.findByBookingCode(bookingCode.trim())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt vé: " + bookingCode));

        if (userId != null && !userId.equals(booking.getUserId())) {
            throw new IllegalArgumentException("Đơn đặt vé không thuộc về tài khoản này");
        }

        if ("PAID".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalArgumentException("Đơn đặt vé này đã được thanh toán");
        }

        if ("EXPIRED".equalsIgnoreCase(booking.getStatus()) || "CANCELLED".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalArgumentException("Đơn đặt vé đã hết hạn hoặc bị hủy");
        }

        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        if (booking.getExpiresAt() != null && !booking.getExpiresAt().isAfter(now)) {
            throw new IllegalArgumentException("Đơn đặt vé đã hết hạn thanh toán, vui lòng đặt lại");
        }

        String txnRef = booking.getBookingCode() + "_" + System.currentTimeMillis();
        long amount = booking.getFinalAmount().multiply(BigDecimal.valueOf(100)).longValue();

        LocalDateTime expireTime = (booking.getExpiresAt() != null && booking.getExpiresAt().isAfter(now.plusSeconds(30)))
                ? booking.getExpiresAt()
                : now.plusMinutes(15);

        Map<String, String> vnpParams = new HashMap<>();
        vnpParams.put("vnp_Version", "2.1.0");
        vnpParams.put("vnp_Command", "pay");
        vnpParams.put("vnp_TmnCode", tmnCode.trim());
        vnpParams.put("vnp_Amount", String.valueOf(amount));
        vnpParams.put("vnp_CurrCode", "VND");
        vnpParams.put("vnp_TxnRef", txnRef);
        vnpParams.put("vnp_OrderInfo", "Thanh toan ve xem phim " + booking.getBookingCode());
        vnpParams.put("vnp_OrderType", "other");
        vnpParams.put("vnp_Locale", "vn");
        vnpParams.put("vnp_ReturnUrl", returnUrl);
        vnpParams.put("vnp_IpAddr", normalizeIpv4(clientIp));
        vnpParams.put("vnp_CreateDate", now.format(VNP_DATE_FORMAT));
        vnpParams.put("vnp_ExpireDate", expireTime.format(VNP_DATE_FORMAT));

        List<String> fieldNames = new ArrayList<>(vnpParams.keySet());
        Collections.sort(fieldNames);

        StringBuilder hashData = new StringBuilder();
        StringBuilder query = new StringBuilder();

        for (Iterator<String> itr = fieldNames.iterator(); itr.hasNext(); ) {
            String fieldName = itr.next();
            String fieldValue = vnpParams.get(fieldName);
            if (fieldValue != null && !fieldValue.isEmpty()) {
                String encodedValue = URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII);
                String encodedName = URLEncoder.encode(fieldName, StandardCharsets.US_ASCII);
                hashData.append(fieldName).append('=').append(encodedValue);
                query.append(encodedName).append('=').append(encodedValue);
                if (itr.hasNext()) {
                    query.append('&');
                    hashData.append('&');
                }
            }
        }

        String secureHash = hmacSHA512(hashSecret.trim(), hashData.toString());
        String fullPaymentUrl = payUrl + "?" + query + "&vnp_SecureHash=" + secureHash;

        // Lưu / cập nhật bản ghi Payment
        Payment payment = paymentRepository.findByBookingId(booking.getId())
                .orElseGet(() -> Payment.builder().bookingId(booking.getId()).build());
        payment.setTxnRef(txnRef);
        payment.setAmount(booking.getFinalAmount());
        payment.setPaymentMethod("VNPAY");
        payment.setStatus("PENDING");
        paymentRepository.save(payment);

        booking.setPaymentMethod("VNPAY");
        bookingRepository.save(booking);

        log.info("Generated VNPay payment URL for booking {}: txnRef={}", booking.getBookingCode(), txnRef);

        return CreatePaymentUrlResponse.builder()
                .paymentUrl(fullPaymentUrl)
                .txnRef(txnRef)
                .bookingCode(booking.getBookingCode())
                .amount(booking.getFinalAmount())
                .build();
    }

    /**
     * Xác thực chữ ký HMAC-SHA512 trả về từ VNPay.
     */
    public boolean validateSignature(Map<String, String> fields) {
        if (fields == null || hashSecret == null || hashSecret.isBlank()) {
            return false;
        }
        String secureHash = fields.get("vnp_SecureHash");
        if (secureHash == null || secureHash.isBlank()) {
            return false;
        }

        Map<String, String> paramsToSign = new HashMap<>(fields);
        paramsToSign.remove("vnp_SecureHash");
        paramsToSign.remove("vnp_SecureHashType");

        List<String> fieldNames = new ArrayList<>(paramsToSign.keySet());
        Collections.sort(fieldNames);

        StringBuilder hashData = new StringBuilder();
        boolean first = true;
        for (String fieldName : fieldNames) {
            String fieldValue = paramsToSign.get(fieldName);
            if (fieldValue != null && !fieldValue.isEmpty()) {
                if (!first) {
                    hashData.append('&');
                }
                hashData.append(fieldName)
                        .append('=')
                        .append(URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII));
                first = false;
            }
        }

        String calculatedHash = hmacSHA512(hashSecret.trim(), hashData.toString());
        return MessageDigest.isEqual(
                calculatedHash.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8),
                secureHash.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }

    /**
     * Xử lý Webhook IPN (Server-to-Server) từ VNPay.
     */
    @Transactional
    public Map<String, String> processIpn(Map<String, String> params) {
        Map<String, String> response = new HashMap<>();

        if (!validateSignature(params)) {
            log.warn("VNPay IPN: Chữ ký không hợp lệ");
            response.put("RspCode", "97");
            response.put("Message", "Invalid Checksum");
            return response;
        }

        String txnRef = params.get("vnp_TxnRef");
        String vnpResponseCode = params.get("vnp_ResponseCode");
        String vnpTransactionStatus = params.get("vnp_TransactionStatus");
        String vnpAmountStr = params.get("vnp_Amount");
        String bankCode = params.get("vnp_BankCode");
        String transactionNo = params.get("vnp_TransactionNo");
        String payDate = params.get("vnp_PayDate");

        Payment payment = paymentRepository.findByTxnRef(txnRef).orElse(null);
        Booking booking = resolveBooking(payment, txnRef);

        if (booking == null) {
            log.warn("VNPay IPN: Không tìm thấy đơn hàng cho txnRef={}", txnRef);
            response.put("RspCode", "01");
            response.put("Message", "Order not found");
            return response;
        }

        long vnpAmount = parseVnpAmount(vnpAmountStr);
        if (booking.getFinalAmount().longValue() != vnpAmount) {
            log.warn("VNPay IPN: Sai số tiền cho booking {}: expected={}, received={}",
                    booking.getBookingCode(), booking.getFinalAmount(), vnpAmount);
            response.put("RspCode", "04");
            response.put("Message", "Invalid Amount");
            return response;
        }

        if ("PAID".equalsIgnoreCase(booking.getStatus())) {
            log.info("VNPay IPN: Đơn hàng {} đã được xác nhận trước đó", booking.getBookingCode());
            response.put("RspCode", "02");
            response.put("Message", "Order already confirmed");
            return response;
        }

        boolean isSuccess = "00".equals(vnpResponseCode)
                && (vnpTransactionStatus == null || "00".equals(vnpTransactionStatus));

        if (isSuccess) {
            confirmPaidBooking(booking, payment, txnRef, bankCode, vnpResponseCode, transactionNo, payDate);
            log.info("VNPay IPN: Thanh toán thành công cho đơn {}", booking.getBookingCode());
        } else {
            if (payment != null) {
                payment.setStatus("FAILED");
                payment.setVnpResponseCode(vnpResponseCode);
                payment.setBankCode(bankCode);
                paymentRepository.save(payment);
            }
            log.warn("VNPay IPN: Giao dịch thất bại cho đơn {}: responseCode={}",
                    booking.getBookingCode(), vnpResponseCode);
        }

        response.put("RspCode", "00");
        response.put("Message", "Confirm Success");
        return response;
    }

    /**
     * Xử lý chuyển hướng Return URL sau khi người dùng thao tác trên cổng VNPay.
     */
    @Transactional
    public PaymentReturnDto handleReturn(Map<String, String> params) {
        if (!validateSignature(params)) {
            log.warn("VNPay Return: Chữ ký không hợp lệ");
            return PaymentReturnDto.builder()
                    .status("INVALID_SIGNATURE")
                    .message("Chữ ký giao dịch VNPay không hợp lệ.")
                    .build();
        }

        String txnRef = params.get("vnp_TxnRef");
        String vnpResponseCode = params.get("vnp_ResponseCode");
        String vnpTransactionStatus = params.get("vnp_TransactionStatus");
        String vnpAmountStr = params.get("vnp_Amount");
        String bankCode = params.get("vnp_BankCode");
        String transactionNo = params.get("vnp_TransactionNo");
        String payDate = params.get("vnp_PayDate");

        Payment payment = paymentRepository.findByTxnRef(txnRef).orElse(null);
        Booking booking = resolveBooking(payment, txnRef);

        if (booking == null) {
            return PaymentReturnDto.builder()
                    .txnRef(txnRef)
                    .status("FAILED")
                    .message("Không tìm thấy đơn đặt vé tương ứng.")
                    .build();
        }

        long vnpAmount = parseVnpAmount(vnpAmountStr);
        if (vnpAmountStr != null && booking.getFinalAmount().longValue() != vnpAmount) {
            return PaymentReturnDto.builder()
                    .bookingCode(booking.getBookingCode())
                    .txnRef(txnRef)
                    .status("FAILED")
                    .amount(booking.getFinalAmount())
                    .message("Số tiền thanh toán không khớp với đơn hàng.")
                    .build();
        }

        boolean isSuccess = "00".equals(vnpResponseCode)
                && (vnpTransactionStatus == null || "00".equals(vnpTransactionStatus));

        if (isSuccess) {
            if (!"PAID".equalsIgnoreCase(booking.getStatus())) {
                confirmPaidBooking(booking, payment, txnRef, bankCode, vnpResponseCode, transactionNo, payDate);
            }
            return PaymentReturnDto.builder()
                    .bookingCode(booking.getBookingCode())
                    .txnRef(txnRef)
                    .status("PAID")
                    .amount(booking.getFinalAmount())
                    .message("Thanh toán VNPay thành công!")
                    .build();
        } else {
            if (payment != null && !"SUCCESS".equalsIgnoreCase(payment.getStatus())) {
                payment.setStatus("FAILED");
                payment.setVnpResponseCode(vnpResponseCode);
                payment.setBankCode(bankCode);
                paymentRepository.save(payment);
            }
            return PaymentReturnDto.builder()
                    .bookingCode(booking.getBookingCode())
                    .txnRef(txnRef)
                    .status("FAILED")
                    .amount(booking.getFinalAmount())
                    .message(resolveErrorMessage(vnpResponseCode))
                    .build();
        }
    }

    /**
     * Hoàn tiền giao dịch VNPay (vnp_Command=refund, toàn phần 02) khi khách hủy vé đã thanh toán.
     */
    @Transactional
    public RefundPaymentResponse refundTransaction(Booking booking, String clientIp, String createdBy) {
        if (booking == null) {
            throw new IllegalArgumentException("Đơn đặt vé không hợp lệ");
        }
        if (tmnCode == null || tmnCode.isBlank() || hashSecret == null || hashSecret.isBlank()) {
            throw new IllegalStateException("Chưa cấu hình VNPAY_TMN_CODE hoặc VNPAY_HASH_SECRET");
        }

        Payment payment = paymentRepository.findByBookingId(booking.getId())
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy thông tin thanh toán VNPay cho đơn: " + booking.getBookingCode()));

        if ("REFUNDED".equalsIgnoreCase(payment.getStatus())) {
            return RefundPaymentResponse.builder()
                    .bookingCode(booking.getBookingCode())
                    .refundId(payment.getVnpTransactionNo())
                    .status("REFUNDED")
                    .message("Giao dịch VNPay đã được hoàn tiền trước đó.")
                    .build();
        }

        String requestId = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        String version = "2.1.0";
        String command = "refund";
        String transactionType = "02"; // Hoàn toàn phần
        String txnRef = payment.getTxnRef();
        long amount = payment.getAmount().multiply(BigDecimal.valueOf(100)).longValue();
        String orderInfo = "Hoan tien huy ve " + booking.getBookingCode();
        String transactionNo = payment.getVnpTransactionNo() != null ? payment.getVnpTransactionNo() : "0";
        String transactionDate = payment.getVnpPayDate() != null
                ? payment.getVnpPayDate()
                : (payment.getPaidAt() != null ? payment.getPaidAt().format(VNP_DATE_FORMAT) : LocalDateTime.now(VIETNAM_ZONE).format(VNP_DATE_FORMAT));
        String createBy = (createdBy != null && !createdBy.isBlank()) ? createdBy : "customer";
        String createDate = LocalDateTime.now(VIETNAM_ZONE).format(VNP_DATE_FORMAT);
        String ipAddr = normalizeIpv4(clientIp);

        String hashData = String.join("|",
                requestId, version, command, tmnCode.trim(), transactionType,
                txnRef, String.valueOf(amount), transactionNo, transactionDate,
                createBy, createDate, ipAddr, orderInfo
        );
        String secureHash = hmacSHA512(hashSecret.trim(), hashData);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("vnp_RequestId", requestId);
        payload.put("vnp_Version", version);
        payload.put("vnp_Command", command);
        payload.put("vnp_TmnCode", tmnCode.trim());
        payload.put("vnp_TransactionType", transactionType);
        payload.put("vnp_TxnRef", txnRef);
        payload.put("vnp_Amount", amount);
        payload.put("vnp_OrderInfo", orderInfo);
        payload.put("vnp_TransactionNo", transactionNo);
        payload.put("vnp_TransactionDate", transactionDate);
        payload.put("vnp_CreateBy", createBy);
        payload.put("vnp_CreateDate", createDate);
        payload.put("vnp_IpAddr", ipAddr);
        payload.put("vnp_SecureHash", secureHash);

        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);

            log.info("Sending VNPay Refund request for booking {}: txnRef={}", booking.getBookingCode(), txnRef);
            ResponseEntity<String> response = restTemplate.postForEntity(apiUrl, entity, String.class);

            JsonNode resJson = objectMapper.readTree(response.getBody());
            String respCode = resJson.path("vnp_ResponseCode").asText();
            String respMsg = resJson.path("vnp_Message").asText();
            String refundTxnNo = resJson.path("vnp_TransactionNo").asText(requestId);

            if (!"00".equals(respCode)) {
                throw new IllegalStateException("VNPay từ chối hoàn tiền (mã " + respCode + "): " + respMsg);
            }

            // 1. Cập nhật Payment -> REFUNDED
            payment.setStatus("REFUNDED");
            payment.setVnpResponseCode(respCode);
            payment.setRefundedAt(LocalDateTime.now());
            paymentRepository.save(payment);

            // 2. Cập nhật Booking -> CANCELLED
            booking.setStatus("CANCELLED");
            bookingRepository.save(booking);

            // 3. Hủy vé & nhả ghế
            List<Ticket> tickets = ticketRepository.findByBookingId(booking.getId());
            List<Long> seatIds = new ArrayList<>();
            for (Ticket ticket : tickets) {
                ticket.setStatus("cancelled");
                ticketRepository.save(ticket);
                if (ticket.getSeat() != null) {
                    seatIds.add(ticket.getSeat().getId());
                }
            }

            if (booking.getShowtime() != null && !seatIds.isEmpty()) {
                Long showtimeId = booking.getShowtime().getId();
                List<ShowtimeSeat> seats = showtimeSeatRepository.findByShowtimeId(showtimeId);
                for (ShowtimeSeat ss : seats) {
                    if (seatIds.contains(ss.getSeatId())) {
                        ss.setStatus("available");
                        ss.setHeldByUserId(null);
                        ss.setHoldExpiresAt(null);
                        showtimeSeatRepository.save(ss);
                    }
                }
                if (eventPublisher != null) {
                    eventPublisher.publishEvent(new SeatStatusEvent(showtimeId, seatIds, "AVAILABLE", null, null));
                }
            }

            // 4. Hoàn lượt sử dụng voucher nếu có
            if (booking.getPromotion() != null) {
                Promotion promo = booking.getPromotion();
                promo.setUsedCount(Math.max(0, promo.getUsedCount() - 1));
                promotionRepository.save(promo);
            }

            log.info("VNPay refund successful for booking {}: refundTxnNo={}", booking.getBookingCode(), refundTxnNo);
            return RefundPaymentResponse.builder()
                    .bookingCode(booking.getBookingCode())
                    .refundId(refundTxnNo)
                    .status("REFUNDED")
                    .message("Hoàn tiền và hủy vé thành công qua VNPay!")
                    .build();

        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            log.error("Lỗi khi gọi VNPay Refund API cho đơn {}: {}", booking.getBookingCode(), e.getMessage(), e);
            throw new RuntimeException("Không thể hoàn tiền qua VNPay: " + e.getMessage(), e);
        }
    }

    /**
     * Chốt đơn thành công: Payment -> SUCCESS, Booking -> PAID, Ticket -> valid + QR, Seat -> booked, WebSocket & Email.
     */
    private void confirmPaidBooking(Booking booking, Payment payment, String txnRef,
                                    String bankCode, String responseCode, String transactionNo, String payDate) {
        LocalDateTime now = LocalDateTime.now();

        if (payment == null) {
            payment = Payment.builder()
                    .bookingId(booking.getId())
                    .txnRef(txnRef != null ? txnRef : booking.getBookingCode())
                    .amount(booking.getFinalAmount())
                    .paymentMethod("VNPAY")
                    .build();
        }
        payment.setStatus("SUCCESS");
        payment.setPaidAt(now);
        payment.setBankCode(bankCode);
        payment.setVnpResponseCode(responseCode);
        payment.setVnpTransactionNo(transactionNo);
        payment.setVnpPayDate(payDate);
        paymentRepository.save(payment);

        booking.setStatus("PAID");
        bookingRepository.save(booking);

        List<Ticket> tickets = ticketRepository.findByBookingId(booking.getId());
        List<String> seatNumbers = new ArrayList<>();
        List<Long> seatIds = new ArrayList<>();

        for (Ticket ticket : tickets) {
            ticket.setStatus("valid");
            if (ticket.getTicketCode() == null || ticket.getTicketCode().isBlank()) {
                ticket.setTicketCode(UUID.randomUUID().toString());
            }
            ticket.setQrPayload(ticket.getTicketCode());
            ticketRepository.save(ticket);

            if (ticket.getSeat() != null) {
                seatNumbers.add(ticket.getSeat().getSeatNumber());
                seatIds.add(ticket.getSeat().getId());
            }
        }

        if (booking.getShowtime() != null && !seatIds.isEmpty()) {
            Long showtimeId = booking.getShowtime().getId();
            List<ShowtimeSeat> seats = showtimeSeatRepository.findByShowtimeId(showtimeId);
            for (ShowtimeSeat ss : seats) {
                if (seatIds.contains(ss.getSeatId())) {
                    ss.setStatus("booked");
                    ss.setHeldByUserId(null);
                    ss.setHoldExpiresAt(null);
                    showtimeSeatRepository.save(ss);
                }
            }

            if (eventPublisher != null) {
                eventPublisher.publishEvent(new SeatStatusEvent(showtimeId, seatIds, "BOOKED", booking.getUserId(), null));
            }
        }

        try {
            String email = booking.getCustomerEmail();
            if (email != null && !email.isBlank()) {
                String movieTitle = booking.getShowtime() != null && booking.getShowtime().getMovie() != null
                        ? booking.getShowtime().getMovie().getTitle() : "Phim chiếu rạp";
                String showtimeInfo = booking.getShowtime() != null
                        ? booking.getShowtime().getStartTime().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")) : "";
                String seatsStr = String.join(", ", seatNumbers);

                emailService.sendTicketEmail(
                        email,
                        booking.getBookingCode(),
                        movieTitle,
                        showtimeInfo,
                        seatsStr,
                        booking.getFinalAmount().toPlainString()
                );
            }
        } catch (Exception e) {
            log.error("Không thể gửi email vé điện tử cho đơn {}: {}", booking.getBookingCode(), e.getMessage());
        }
    }

    private Booking resolveBooking(Payment payment, String txnRef) {
        if (payment != null) {
            return bookingRepository.findById(payment.getBookingId()).orElse(null);
        }
        if (txnRef != null && !txnRef.isBlank()) {
            String bookingCode = txnRef.contains("_") ? txnRef.substring(0, txnRef.indexOf('_')) : txnRef;
            return bookingRepository.findByBookingCode(bookingCode).orElse(null);
        }
        return null;
    }

    private long parseVnpAmount(String vnpAmountStr) {
        if (vnpAmountStr == null || vnpAmountStr.isBlank()) return 0;
        try {
            return Long.parseLong(vnpAmountStr) / 100;
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private String normalizeIpv4(String clientIp) {
        if (clientIp == null || clientIp.isBlank()
                || "0:0:0:0:0:0:0:1".equals(clientIp)
                || "::1".equals(clientIp)) {
            return "127.0.0.1";
        }
        return clientIp.trim();
    }

    private String resolveErrorMessage(String code) {
        if (code == null) return "Giao dịch VNPay không thành công.";
        return switch (code) {
            case "24" -> "Bạn đã hủy giao dịch thanh toán trên VNPay.";
            case "51" -> "Tài khoản không đủ số dư để thực hiện giao dịch.";
            case "11" -> "Đã hết thời gian chờ thanh toán VNPay. Vui lòng thử lại.";
            case "12" -> "Thẻ hoặc tài khoản của bạn đang bị khóa.";
            case "13" -> "Sai mật khẩu xác thực giao dịch (OTP).";
            case "65" -> "Tài khoản đã vượt quá hạn mức giao dịch trong ngày.";
            case "75" -> "Ngân hàng thanh toán đang bảo trì.";
            default -> "Giao dịch VNPay không thành công (mã lỗi: " + code + ").";
        };
    }

    public static String hmacSHA512(String key, String data) {
        try {
            if (key == null || data == null) return "";
            Mac hmac = Mac.getInstance("HmacSHA512");
            SecretKeySpec secretKey = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512");
            hmac.init(secretKey);
            byte[] bytes = hmac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) {
                sb.append(String.format("%02x", b & 0xff));
            }
            return sb.toString();
        } catch (Exception e) {
            log.error("Lỗi tính HMAC SHA512", e);
            throw new RuntimeException("Lỗi tính toán chữ ký bảo mật VNPay", e);
        }
    }
}
