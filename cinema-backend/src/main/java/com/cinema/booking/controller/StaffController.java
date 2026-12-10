package com.cinema.booking.controller;

import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.dto.StaffDtos.*;
import com.cinema.booking.entity.FoodCombo;
import com.cinema.booking.repository.FoodComboRepository;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.StaffService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/staff")
@RequiredArgsConstructor
public class StaffController {

    private final StaffService staffService;
    private final FoodComboRepository foodComboRepository;

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<StaffProfileDto>> getProfile(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(required = false) Long cinemaId) {
        return ResponseEntity.ok(ApiResponse.success(staffService.getProfile(user.getId(), cinemaId)));
    }

    @GetMapping("/pos/showtimes")
    public ResponseEntity<ApiResponse<List<StaffShowtimeDto>>> getPosShowtimes(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long cinemaId) {
        return ResponseEntity.ok(ApiResponse.success(staffService.getPosShowtimes(user.getId(), date, q, cinemaId)));
    }

    @GetMapping("/pos/customers/lookup")
    public ResponseEntity<ApiResponse<StaffCustomerDto>> lookupCustomer(@RequestParam String q) {
        return ResponseEntity.ok(ApiResponse.success(staffService.lookupCustomer(q)));
    }

    @PostMapping("/pos/bookings")
    public ResponseEntity<ApiResponse<StaffBookingDto>> createPosBooking(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestBody PosCreateBookingRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Thanh toán POS & xuất vé thành công!",
                staffService.createPosBooking(user.getId(), request)));
    }

    @GetMapping("/pos/shift-summary")
    public ResponseEntity<ApiResponse<ShiftSummaryDto>> getShiftSummary(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(required = false) String date) {
        return ResponseEntity.ok(ApiResponse.success(staffService.getShiftSummary(user.getId(), date)));
    }

    @GetMapping("/checkin/inspect")
    public ResponseEntity<ApiResponse<CheckInInspectDto>> inspectCheckIn(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam String code) {
        return ResponseEntity.ok(ApiResponse.success(staffService.inspectCheckIn(user.getId(), code)));
    }

    @PostMapping("/checkin/confirm")
    public ResponseEntity<ApiResponse<CheckInInspectDto>> confirmCheckIn(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestBody CheckInConfirmRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Xác nhận soát vé vào rạp thành công!",
                staffService.confirmCheckIn(user.getId(), request)));
    }

    @GetMapping("/bookings/search")
    public ResponseEntity<ApiResponse<List<StaffBookingDto>>> searchBookings(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(ApiResponse.success(staffService.searchBookings(user.getId(), q)));
    }

    @PostMapping("/bookings/{id}/confirm-payment")
    public ResponseEntity<ApiResponse<StaffBookingDto>> confirmCounterPayment(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @RequestBody(required = false) CounterPaymentRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Xác nhận thu tiền tại quầy thành công!",
                staffService.confirmCounterPayment(user.getId(), id, request)));
    }

    @PostMapping("/bookings/{id}/deliver-combos")
    public ResponseEntity<ApiResponse<StaffBookingDto>> deliverCombos(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Đã xác nhận giao combo bắp nước!",
                staffService.deliverCombos(user.getId(), id)));
    }

    @PostMapping("/bookings/{id}/resend-email")
    public ResponseEntity<ApiResponse<Void>> resendTicketEmail(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @RequestBody(required = false) ResendEmailRequest request) {
        staffService.resendTicketEmail(user.getId(), id, request != null ? request.getEmail() : null);
        return ResponseEntity.ok(ApiResponse.success("Đã gửi lại vé điện tử qua email!", null));
    }

    @GetMapping("/pos/combos")
    public ResponseEntity<ApiResponse<List<FoodCombo>>> getPosCombos() {
        List<FoodCombo> list = foodComboRepository.findAll().stream()
                .filter(c -> !"deleted".equalsIgnoreCase(c.getStatus()))
                .toList();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @PatchMapping("/pos/combos/{id}/availability")
    public ResponseEntity<ApiResponse<FoodCombo>> togglePosComboAvailability(
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload) {
        FoodCombo combo = foodComboRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Combo không tồn tại"));
        boolean available = payload.get("isAvailable") != null
                ? Boolean.parseBoolean(String.valueOf(payload.get("isAvailable")))
                : !Boolean.TRUE.equals(combo.getIsAvailable());
        combo.setIsAvailable(available);
        FoodCombo saved = foodComboRepository.save(combo);
        return ResponseEntity.ok(ApiResponse.success(
                available ? "Đã mở bán lại món!" : "Đã tắt món (hết hàng)!", saved));
    }
}
