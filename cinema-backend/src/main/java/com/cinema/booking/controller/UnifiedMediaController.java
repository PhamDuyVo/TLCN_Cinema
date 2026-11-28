package com.cinema.booking.controller;

import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.entity.MediaAsset.Category;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.MediaAssetService;
import com.cinema.booking.service.MediaAssetService.MediaAssetDto;
import com.cinema.booking.service.MediaAssetService.UploadSessionResponse;
import com.cinema.booking.service.S3MediaStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class UnifiedMediaController {

    private final MediaAssetService mediaAssetService;
    private final S3MediaStorageService s3Storage;

    @GetMapping("/admin/media-library/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> status() {
        boolean connected = s3Storage.verifyBucketConnection();
        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "provider", "s3",
                "bucket", s3Storage.getBucket(),
                "region", s3Storage.getRegion(),
                "connected", connected
        )));
    }

    @GetMapping("/admin/media-library")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<MediaAssetDto>>> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String mediaType,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String usage) {
        return ResponseEntity.ok(ApiResponse.success(mediaAssetService.listLibrary(search, mediaType, category, usage)));
    }

    @PostMapping("/admin/media-library/upload-session")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<UploadSessionResponse>> createUploadSession(
            @RequestBody Map<String, Object> payload,
            @AuthenticationPrincipal UserPrincipal admin) {
        String filename = String.valueOf(payload.getOrDefault("filename", "upload.bin"));
        String contentType = String.valueOf(payload.getOrDefault("contentType", ""));
        long sizeBytes = payload.get("sizeBytes") instanceof Number n ? n.longValue() : 0L;
        Category category = Category.valueOf(String.valueOf(payload.getOrDefault("category", "MOVIE_POSTER")).toUpperCase());
        String displayName = payload.get("displayName") != null ? String.valueOf(payload.get("displayName")) : null;
        String altText = payload.get("altText") != null ? String.valueOf(payload.get("altText")) : null;
        String caption = payload.get("caption") != null ? String.valueOf(payload.get("caption")) : null;

        UploadSessionResponse res = mediaAssetService.createUploadSession(
                filename, contentType, sizeBytes, category, displayName, altText, caption,
                admin != null ? admin.getId() : null
        );
        return ResponseEntity.ok(ApiResponse.success("Đã tạo phiên upload Amazon S3", res));
    }

    @PostMapping("/admin/media-library/{assetId}/confirm")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<MediaAssetDto>> confirmUpload(
            @PathVariable String assetId,
            @RequestBody(required = false) Map<String, Object> payload) {
        Integer durationSeconds = payload != null && payload.get("durationSeconds") instanceof Number n
                ? n.intValue()
                : null;
        return ResponseEntity.ok(ApiResponse.success("Xác nhận media thành công!",
                mediaAssetService.confirmUpload(assetId, durationSeconds)));
    }

    @PostMapping("/admin/media-library/upload-direct")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<MediaAssetDto>> uploadDirect(
            @RequestParam("file") MultipartFile file,
            @RequestParam(defaultValue = "MOVIE_POSTER") String category,
            @RequestParam(required = false) String displayName,
            @RequestParam(required = false) String altText,
            @RequestParam(required = false) String caption,
            @AuthenticationPrincipal UserPrincipal admin) {
        Category cat = Category.valueOf(category.toUpperCase());
        return ResponseEntity.ok(ApiResponse.success("Tải lên Amazon S3 thành công!",
                mediaAssetService.uploadDirect(file, cat, displayName, altText, caption,
                        admin != null ? admin.getId() : null)));
    }

    @PatchMapping("/admin/media-library/{assetId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<MediaAssetDto>> updateMetadata(
            @PathVariable String assetId,
            @RequestBody Map<String, String> payload) {
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật thông tin media",
                mediaAssetService.updateMetadata(assetId, payload.get("displayName"),
                        payload.get("caption"), payload.get("altText"))));
    }

    @DeleteMapping("/admin/media-library/{assetId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteAsset(@PathVariable String assetId) {
        mediaAssetService.deleteAsset(assetId);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa media khỏi Amazon S3!", null));
    }

    /** Public endpoint to refresh presigned GET URL for published READY assets. */
    @GetMapping("/media/public/{assetId}")
    public ResponseEntity<ApiResponse<Map<String, String>>> getPublicMediaUrl(@PathVariable String assetId) {
        String url = mediaAssetService.resolvePresignedGetUrl(assetId);
        if (url == null) {
            throw new IllegalArgumentException("Không tìm thấy tài nguyên media khả dụng.");
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url)));
    }
}
