package com.cinema.booking.controller;

import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.entity.Banner;
import com.cinema.booking.repository.BannerRepository;
import com.cinema.booking.service.MediaAssetService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class BannerController {

    private final BannerRepository bannerRepository;
    private final MediaAssetService mediaAssetService;

    public record BannerDto(
            Long id,
            String title,
            String subtitle,
            String ctaLabel,
            String targetUrl,
            String mediaAssetId,
            String imageUrl,
            String videoMediaAssetId,
            String videoUrl,
            Integer displayOrder,
            String status
    ) {}

    @GetMapping("/banners")
    public ResponseEntity<ApiResponse<List<BannerDto>>> getPublicBanners() {
        List<BannerDto> list = bannerRepository.findByStatusOrderByDisplayOrderAscIdAsc("active")
                .stream()
                .map(this::toDto)
                .toList();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/admin/banners")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<BannerDto>>> getAllBanners() {
        return ResponseEntity.ok(ApiResponse.success(
                bannerRepository.findAllByOrderByDisplayOrderAscIdAsc().stream().map(this::toDto).toList()
        ));
    }

    @PostMapping("/admin/banners")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<BannerDto>> createBanner(@RequestBody Map<String, Object> payload) {
        Banner b = Banner.builder()
                .title(String.valueOf(payload.getOrDefault("title", "UTE Cinema")))
                .subtitle(asNullable(payload.get("subtitle")))
                .ctaLabel(asNullable(payload.get("ctaLabel")))
                .targetUrl(asNullable(payload.get("targetUrl")))
                .mediaAssetId(asNullable(payload.get("mediaAssetId")))
                .imageUrl(asNullable(payload.get("imageUrl")))
                .videoMediaAssetId(asNullable(payload.get("videoMediaAssetId")))
                .displayOrder(payload.get("displayOrder") instanceof Number n ? n.intValue() : 0)
                .status(payload.get("status") != null ? String.valueOf(payload.get("status")) : "active")
                .build();
        return ResponseEntity.ok(ApiResponse.success("Đã tạo banner!", toDto(bannerRepository.save(b))));
    }

    @PutMapping("/admin/banners/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<BannerDto>> updateBanner(@PathVariable Long id,
                                                               @RequestBody Map<String, Object> payload) {
        Banner b = bannerRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Banner không tồn tại"));
        if (payload.get("title") != null) b.setTitle(String.valueOf(payload.get("title")));
        if (payload.containsKey("subtitle")) b.setSubtitle(asNullable(payload.get("subtitle")));
        if (payload.containsKey("ctaLabel")) b.setCtaLabel(asNullable(payload.get("ctaLabel")));
        if (payload.containsKey("targetUrl")) b.setTargetUrl(asNullable(payload.get("targetUrl")));
        if (payload.containsKey("mediaAssetId")) b.setMediaAssetId(asNullable(payload.get("mediaAssetId")));
        if (payload.containsKey("imageUrl")) b.setImageUrl(asNullable(payload.get("imageUrl")));
        if (payload.containsKey("videoMediaAssetId")) b.setVideoMediaAssetId(asNullable(payload.get("videoMediaAssetId")));
        if (payload.get("displayOrder") instanceof Number n) b.setDisplayOrder(n.intValue());
        if (payload.get("status") != null) b.setStatus(String.valueOf(payload.get("status")));
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật banner!", toDto(bannerRepository.save(b))));
    }

    @DeleteMapping("/admin/banners/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteBanner(@PathVariable Long id) {
        bannerRepository.deleteById(id);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa banner!", null));
    }

    private BannerDto toDto(Banner b) {
        String img = mediaAssetService.resolveMediaUrl(b.getMediaAssetId(), b.getImageUrl());
        String vid = mediaAssetService.resolvePresignedGetUrl(b.getVideoMediaAssetId());
        return new BannerDto(
                b.getId(), b.getTitle(), b.getSubtitle(), b.getCtaLabel(), b.getTargetUrl(),
                b.getMediaAssetId(), img, b.getVideoMediaAssetId(), vid,
                b.getDisplayOrder(), b.getStatus()
        );
    }

    private static String asNullable(Object v) {
        if (v == null) return null;
        String s = String.valueOf(v).trim();
        return s.isEmpty() || "null".equals(s) ? null : s;
    }
}
