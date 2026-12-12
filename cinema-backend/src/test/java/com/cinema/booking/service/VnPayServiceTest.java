package com.cinema.booking.service;

import com.cinema.booking.dto.PaymentDtos.CreatePaymentUrlResponse;
import com.cinema.booking.dto.PaymentDtos.PaymentReturnDto;
import com.cinema.booking.dto.PaymentDtos.RefundPaymentResponse;
import com.cinema.booking.entity.Booking;
import com.cinema.booking.entity.Payment;
import com.cinema.booking.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class VnPayServiceTest {

    private final BookingRepository bookingRepo = mock(BookingRepository.class);
    private final PaymentRepository paymentRepo = mock(PaymentRepository.class);
    private final TicketRepository ticketRepo = mock(TicketRepository.class);
    private final ShowtimeSeatRepository seatRepo = mock(ShowtimeSeatRepository.class);
    private final PromotionRepository promoRepo = mock(PromotionRepository.class);
    private final EmailService emailService = mock(EmailService.class);
    private final ApplicationEventPublisher eventPublisher = mock(ApplicationEventPublisher.class);
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate mockRestTemplate = mock(RestTemplate.class);

    private VnPayService service;

    private static final String TEST_TMN_CODE = "TESTTMN1";
    private static final String TEST_HASH_SECRET = "TESTSECRETKEY1234567890ABCDEF123456";

    @BeforeEach
    void setUp() {
        service = new VnPayService(bookingRepo, paymentRepo, ticketRepo, seatRepo, promoRepo, emailService, eventPublisher, objectMapper);
        ReflectionTestUtils.setField(service, "tmnCode", TEST_TMN_CODE);
        ReflectionTestUtils.setField(service, "hashSecret", TEST_HASH_SECRET);
        ReflectionTestUtils.setField(service, "payUrl", "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        ReflectionTestUtils.setField(service, "apiUrl", "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction");
        ReflectionTestUtils.setField(service, "returnUrl", "http://localhost:5000/api/payments/vnpay-return");
        ReflectionTestUtils.setField(service, "restTemplate", mockRestTemplate);
    }

    @Test
    void createsValidVnPayUrlWithHmacSha512() {
        Booking booking = Booking.builder()
                .id(1L)
                .bookingCode("BK12345678")
                .userId(5L)
                .finalAmount(new BigDecimal("120000"))
                .status("PENDING_PAYMENT")
                .build();

        when(bookingRepo.findByBookingCode("BK12345678")).thenReturn(Optional.of(booking));
        when(paymentRepo.findByBookingId(1L)).thenReturn(Optional.empty());

        CreatePaymentUrlResponse res = service.createPaymentUrl(5L, "BK12345678", "0:0:0:0:0:0:0:1");

        assertNotNull(res);
        assertTrue(res.getPaymentUrl().startsWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?"));
        assertTrue(res.getPaymentUrl().contains("vnp_TmnCode=" + TEST_TMN_CODE));
        assertTrue(res.getPaymentUrl().contains("vnp_Amount=12000000"));
        assertTrue(res.getPaymentUrl().contains("vnp_IpAddr=127.0.0.1"));
        assertTrue(res.getPaymentUrl().contains("vnp_SecureHash="));
        assertEquals("VNPAY", booking.getPaymentMethod());
        verify(paymentRepo).save(any(Payment.class));
    }

    @Test
    void processIpnConfirmsBookingWhenSignatureAndAmountValid() {
        Booking booking = Booking.builder()
                .id(1L)
                .bookingCode("BK12345678")
                .userId(5L)
                .finalAmount(new BigDecimal("120000"))
                .status("PENDING_PAYMENT")
                .build();

        Payment payment = Payment.builder()
                .id(10L)
                .bookingId(1L)
                .txnRef("BK12345678_1700000000")
                .amount(new BigDecimal("120000"))
                .paymentMethod("VNPAY")
                .status("PENDING")
                .build();

        when(paymentRepo.findByTxnRef("BK12345678_1700000000")).thenReturn(Optional.of(payment));
        when(bookingRepo.findById(1L)).thenReturn(Optional.of(booking));
        when(ticketRepo.findByBookingId(1L)).thenReturn(Collections.emptyList());

        Map<String, String> params = signParams(Map.of(
                "vnp_TxnRef", "BK12345678_1700000000",
                "vnp_Amount", "12000000",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_BankCode", "NCB",
                "vnp_TransactionNo", "14321987",
                "vnp_PayDate", "20261210231000"
        ));

        Map<String, String> result = service.processIpn(params);

        assertEquals("00", result.get("RspCode"));
        assertEquals("PAID", booking.getStatus());
        assertEquals("SUCCESS", payment.getStatus());
        assertEquals("14321987", payment.getVnpTransactionNo());
        assertEquals("20261210231000", payment.getVnpPayDate());
    }

    @Test
    void processIpnRejectsInvalidSignature() {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_TxnRef", "BK12345678_1");
        params.put("vnp_Amount", "12000000");
        params.put("vnp_ResponseCode", "00");
        params.put("vnp_SecureHash", "invalid_hash");

        Map<String, String> result = service.processIpn(params);
        assertEquals("97", result.get("RspCode"));
    }

    @Test
    void handleReturnMarksFailedWhenCustomerCancels() {
        Booking booking = Booking.builder()
                .id(1L)
                .bookingCode("BK12345678")
                .finalAmount(new BigDecimal("120000"))
                .status("PENDING_PAYMENT")
                .build();

        Payment payment = Payment.builder()
                .id(10L)
                .bookingId(1L)
                .txnRef("BK12345678_1")
                .amount(new BigDecimal("120000"))
                .status("PENDING")
                .build();

        when(paymentRepo.findByTxnRef("BK12345678_1")).thenReturn(Optional.of(payment));
        when(bookingRepo.findById(1L)).thenReturn(Optional.of(booking));

        Map<String, String> params = signParams(Map.of(
                "vnp_TxnRef", "BK12345678_1",
                "vnp_Amount", "12000000",
                "vnp_ResponseCode", "24",
                "vnp_BankCode", "NCB"
        ));

        PaymentReturnDto res = service.handleReturn(params);
        assertEquals("FAILED", res.getStatus());
        assertEquals("FAILED", payment.getStatus());
        assertEquals("24", payment.getVnpResponseCode());
    }

    @Test
    void refundTransactionSuccess() {
        Booking booking = Booking.builder()
                .id(1L)
                .bookingCode("BK12345678")
                .status("PAID")
                .paymentMethod("VNPAY")
                .finalAmount(new BigDecimal("120000"))
                .build();

        Payment payment = Payment.builder()
                .id(10L)
                .bookingId(1L)
                .txnRef("BK12345678_1")
                .amount(new BigDecimal("120000"))
                .vnpTransactionNo("14321987")
                .vnpPayDate("20261210231000")
                .status("SUCCESS")
                .build();

        when(paymentRepo.findByBookingId(1L)).thenReturn(Optional.of(payment));
        when(ticketRepo.findByBookingId(1L)).thenReturn(Collections.emptyList());

        String refundRespJson = """
                {
                    "vnp_ResponseCode": "00",
                    "vnp_Message": "Confirm Success",
                    "vnp_TransactionNo": "99887766"
                }
                """;
        when(mockRestTemplate.postForEntity(eq("https://sandbox.vnpayment.vn/merchant_webapi/api/transaction"), any(HttpEntity.class), eq(String.class)))
                .thenReturn(new ResponseEntity<>(refundRespJson, HttpStatus.OK));

        RefundPaymentResponse res = service.refundTransaction(booking, "127.0.0.1", "user_5");

        assertEquals("REFUNDED", res.getStatus());
        assertEquals("99887766", res.getRefundId());
        assertEquals("REFUNDED", payment.getStatus());
        assertEquals("CANCELLED", booking.getStatus());
    }

    private Map<String, String> signParams(Map<String, String> raw) {
        Map<String, String> map = new HashMap<>(raw);
        List<String> keys = new ArrayList<>(map.keySet());
        Collections.sort(keys);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < keys.size(); i++) {
            String k = keys.get(i);
            if (i > 0) sb.append('&');
            sb.append(k).append('=').append(URLEncoder.encode(map.get(k), StandardCharsets.US_ASCII));
        }
        map.put("vnp_SecureHash", VnPayService.hmacSHA512(TEST_HASH_SECRET, sb.toString()));
        return map;
    }
}
