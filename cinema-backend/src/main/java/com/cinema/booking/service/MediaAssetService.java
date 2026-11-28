package com.cinema.booking.service;

import com.cinema.booking.entity.*;
import com.cinema.booking.entity.MediaAsset.Category;
import com.cinema.booking.entity.MediaAsset.MediaType;
import com.cinema.booking.entity.MediaAsset.Status;
import com.cinema.booking.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class MediaAssetService {

    private final MediaAssetRepository mediaAssetRepository;
    private final S3MediaStorageService s3Storage;
    private final MovieRepository movieRepository;
    private final BannerRepository bannerRepository;
    private final CinemaRepository cinemaRepository;
    private final CinemaImageRepository cinemaImageRepository;
    private final PromotionRepository promotionRepository;
    private final FoodComboRepository foodComboRepository;

    @Value("${app.media.max-poster-bytes:5242880}")
    private long maxPosterBytes;
    @Value("${app.media.max-gallery-bytes:10485760}")
    private long maxGalleryBytes;
    @Value("${app.media.max-banner-bytes:10485760}")
    private long maxBannerBytes;
    @Value("${app.media.max-avatar-bytes:3145728}")
    private long maxAvatarBytes;
    @Value("${app.media.max-trailer-bytes:209715200}")
    private long maxTrailerBytes;

    public record UploadSessionResponse(
            String assetId,
            String uploadUrl,
            String objectKey,
            String contentType,
            long maxBytes
    ) {}

    public record MediaAssetDto(
            String id,
            String storageProvider,
            String bucket,
            String objectKey,
            String originalFilename,
            String displayName,
            String contentType,
            Long sizeBytes,
            String mediaType,
            String category,
            String status,
            Integer durationSeconds,
            String altText,
            String caption,
            Long uploadedBy,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            String previewUrl,
            int usageCount,
            List<String> usedIn
    ) {}

    @Transactional
    public UploadSessionResponse createUploadSession(
            String filename,
            String contentType,
            long sizeBytes,
            Category category,
            String displayName,
            String altText,
            String caption,
            Long adminId
    ) {
        MediaType expectedType = category == Category.MOVIE_TRAILER ? MediaType.VIDEO : MediaType.IMAGE;
        String normalizedMime = normalizeMime(contentType);
        validateMimeForType(normalizedMime, expectedType);

        long maxBytes = maxBytesForCategory(category);
        if (sizeBytes <= 0 || sizeBytes > maxBytes) {
            throw new IllegalArgumentException(
                    "Dung lượng tệp vượt giới hạn cho phép (" + (maxBytes / (1024 * 1024)) + " MB)."
            );
        }

        String ext = extensionForMime(normalizedMime);
        String assetId = UUID.randomUUID().toString();
        String objectKey = prefixForCategory(category) + assetId + "." + ext;

        MediaAsset asset = MediaAsset.builder()
                .id(assetId)
                .storageProvider("s3")
                .bucket(s3Storage.getBucket())
                .objectKey(objectKey)
                .originalFilename(sanitizeFilename(filename))
                .displayName(displayName != null && !displayName.isBlank() ? displayName.trim() : sanitizeFilename(filename))
                .contentType(normalizedMime)
                .sizeBytes(sizeBytes)
                .mediaType(expectedType)
                .category(category)
                .status(Status.PENDING)
                .altText(altText)
                .caption(caption)
                .uploadedBy(adminId)
                .build();

        mediaAssetRepository.save(asset);
        String uploadUrl = s3Storage.createPresignedPutUrl(objectKey, normalizedMime);
        return new UploadSessionResponse(assetId, uploadUrl, objectKey, normalizedMime, maxBytes);
    }

    @Transactional
    public MediaAssetDto confirmUpload(String assetId, Integer durationSeconds) {
        MediaAsset asset = mediaAssetRepository.findById(assetId)
                .orElseThrow(() -> new IllegalArgumentException("Upload session không tồn tại."));

        if (asset.getStatus() == Status.READY) {
            return toDto(asset);
        }

        HeadObjectResponse head;
        try {
            head = s3Storage.headObject(asset.getObjectKey());
        } catch (Exception e) {
            asset.setStatus(Status.FAILED);
            mediaAssetRepository.save(asset);
            throw new IllegalArgumentException("Không tìm thấy tệp đã tải lên trên Amazon S3.");
        }

        long maxBytes = maxBytesForCategory(asset.getCategory());
        long actualSize = head.contentLength() != null ? head.contentLength() : 0L;
        if (actualSize <= 0 || actualSize > maxBytes) {
            s3Storage.deleteObject(asset.getObjectKey());
            asset.setStatus(Status.FAILED);
            mediaAssetRepository.save(asset);
            throw new IllegalArgumentException("Kích thước tệp thực tế không hợp lệ.");
        }

        byte[] prefix = s3Storage.readPrefixBytes(asset.getObjectKey(), 16);
        if (!matchesSignature(prefix, asset.getMediaType(), asset.getContentType())) {
            s3Storage.deleteObject(asset.getObjectKey());
            asset.setStatus(Status.FAILED);
            mediaAssetRepository.save(asset);
            throw new IllegalArgumentException("Chữ ký tệp không khớp định dạng ảnh/video hợp lệ.");
        }

        asset.setSizeBytes(actualSize);
        if (durationSeconds != null && durationSeconds > 0) {
            asset.setDurationSeconds(durationSeconds);
        }
        asset.setStatus(Status.READY);
        return toDto(mediaAssetRepository.save(asset));
    }

    @Transactional
    public MediaAssetDto uploadDirect(
            MultipartFile file,
            Category category,
            String displayName,
            String altText,
            String caption,
            Long adminId
    ) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp hợp lệ.");
        }
        MediaType expectedType = category == Category.MOVIE_TRAILER ? MediaType.VIDEO : MediaType.IMAGE;
        String normalizedMime = normalizeMime(file.getContentType());
        validateMimeForType(normalizedMime, expectedType);

        long maxBytes = maxBytesForCategory(category);
        if (file.getSize() <= 0 || file.getSize() > maxBytes) {
            throw new IllegalArgumentException(
                    "Dung lượng tệp vượt giới hạn cho phép (" + (maxBytes / (1024 * 1024)) + " MB)."
            );
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new IllegalArgumentException("Không thể đọc dữ liệu tệp.");
        }

        if (!matchesSignature(bytes, expectedType, normalizedMime)) {
            throw new IllegalArgumentException("Nội dung tệp không khớp định dạng hợp lệ.");
        }

        String ext = extensionForMime(normalizedMime);
        String assetId = UUID.randomUUID().toString();
        String objectKey = prefixForCategory(category) + assetId + "." + ext;

        s3Storage.putBytes(objectKey, bytes, normalizedMime);

        MediaAsset asset = MediaAsset.builder()
                .id(assetId)
                .storageProvider("s3")
                .bucket(s3Storage.getBucket())
                .objectKey(objectKey)
                .originalFilename(sanitizeFilename(file.getOriginalFilename()))
                .displayName(displayName != null && !displayName.isBlank()
                        ? displayName.trim()
                        : sanitizeFilename(file.getOriginalFilename()))
                .contentType(normalizedMime)
                .sizeBytes((long) bytes.length)
                .mediaType(expectedType)
                .category(category)
                .status(Status.READY)
                .altText(altText)
                .caption(caption)
                .uploadedBy(adminId)
                .build();

        return toDto(mediaAssetRepository.save(asset));
    }

    @Transactional(readOnly = true)
    public List<MediaAssetDto> listLibrary(String search, String mediaType, String category, String usage) {
        List<MediaAsset> all = mediaAssetRepository.findByStatusNotOrderByCreatedAtDesc(Status.DELETED);
        String q = search != null ? search.trim().toLowerCase(Locale.ROOT) : "";

        return all.stream()
                .filter(a -> a.getStatus() == Status.READY)
                .filter(a -> mediaType == null || mediaType.isBlank() || "ALL".equalsIgnoreCase(mediaType)
                        || a.getMediaType().name().equalsIgnoreCase(mediaType))
                .filter(a -> category == null || category.isBlank() || "ALL".equalsIgnoreCase(category)
                        || a.getCategory().name().equalsIgnoreCase(category))
                .filter(a -> q.isEmpty()
                        || a.getDisplayName().toLowerCase(Locale.ROOT).contains(q)
                        || a.getOriginalFilename().toLowerCase(Locale.ROOT).contains(q)
                        || (a.getCaption() != null && a.getCaption().toLowerCase(Locale.ROOT).contains(q)))
                .map(this::toDto)
                .filter(dto -> {
                    if ("USED".equalsIgnoreCase(usage)) return dto.usageCount() > 0;
                    if ("UNUSED".equalsIgnoreCase(usage)) return dto.usageCount() == 0;
                    return true;
                })
                .toList();
    }

    @Transactional
    public MediaAssetDto updateMetadata(String assetId, String displayName, String caption, String altText) {
        MediaAsset asset = mediaAssetRepository.findById(assetId)
                .orElseThrow(() -> new IllegalArgumentException("Media không tồn tại."));
        if (displayName != null && !displayName.isBlank()) asset.setDisplayName(displayName.trim());
        if (caption != null) asset.setCaption(caption.trim());
        if (altText != null) asset.setAltText(altText.trim());
        return toDto(mediaAssetRepository.save(asset));
    }

    @Transactional
    public void deleteAsset(String assetId) {
        MediaAsset asset = mediaAssetRepository.findById(assetId)
                .orElseThrow(() -> new IllegalArgumentException("Media không tồn tại."));
        List<String> refs = findReferences(asset);
        if (!refs.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Không thể xóa media đang được sử dụng tại: " + String.join(", ", refs)
            );
        }
        s3Storage.deleteObject(asset.getObjectKey());
        asset.setStatus(Status.DELETED);
        mediaAssetRepository.save(asset);
    }

    public String resolvePresignedGetUrl(String assetId) {
        if (assetId == null || assetId.isBlank()) return null;
        return mediaAssetRepository.findByIdAndStatus(assetId, Status.READY)
                .map(a -> s3Storage.createPresignedGetUrl(a.getObjectKey()))
                .orElse(null);
    }

    public String resolveMediaUrl(String assetId, String fallbackUrl) {
        if (assetId != null && !assetId.isBlank()) {
            String presigned = resolvePresignedGetUrl(assetId);
            if (presigned != null) return presigned;
        }
        if (fallbackUrl != null && fallbackUrl.startsWith("s3://")) {
            String key = fallbackUrl.substring("s3://".length());
            int slash = key.indexOf('/');
            if (slash > 0) key = key.substring(slash + 1);
            return s3Storage.createPresignedGetUrl(key);
        }
        return fallbackUrl;
    }

    public MediaAssetDto toDto(MediaAsset a) {
        List<String> usedIn = findReferences(a);
        String previewUrl = a.getStatus() == Status.READY ? s3Storage.createPresignedGetUrl(a.getObjectKey()) : null;
        return new MediaAssetDto(
                a.getId(),
                a.getStorageProvider(),
                a.getBucket(),
                a.getObjectKey(),
                a.getOriginalFilename(),
                a.getDisplayName(),
                a.getContentType(),
                a.getSizeBytes(),
                a.getMediaType().name(),
                a.getCategory().name(),
                a.getStatus().name(),
                a.getDurationSeconds(),
                a.getAltText(),
                a.getCaption(),
                a.getUploadedBy(),
                a.getCreatedAt(),
                a.getUpdatedAt(),
                previewUrl,
                usedIn.size(),
                usedIn
        );
    }

    private List<String> findReferences(MediaAsset asset) {
        List<String> refs = new ArrayList<>();
        String id = asset.getId();
        String s3Ref = "media:" + id;

        for (Movie m : movieRepository.findAll()) {
            if (id.equals(m.getPosterMediaAssetId()) || id.equals(m.getTrailerMediaAssetId())
                    || s3Ref.equals(m.getPosterUrl()) || s3Ref.equals(m.getTrailerUrl())) {
                refs.add("Phim: " + m.getTitle());
            }
        }
        for (Banner b : bannerRepository.findAll()) {
            if (id.equals(b.getMediaAssetId()) || id.equals(b.getVideoMediaAssetId())) {
                refs.add("Banner: " + b.getTitle());
            }
        }
        for (Cinema c : cinemaRepository.findAll()) {
            if (s3Ref.equals(c.getCoverImage())) {
                refs.add("Rạp (ảnh đại diện): " + c.getName());
            }
        }
        for (CinemaImage ci : cinemaImageRepository.findAll()) {
            if (s3Ref.equals(ci.getImageUrl())) {
                refs.add("Album rạp #" + ci.getCinemaId());
            }
        }
        for (Promotion p : promotionRepository.findAll()) {
            if (s3Ref.equals(p.getImageUrl())) {
                refs.add("Ưu đãi: " + p.getCode());
            }
        }
        for (FoodCombo fc : foodComboRepository.findAll()) {
            if (s3Ref.equals(fc.getImageUrl())) {
                refs.add("Combo: " + fc.getName());
            }
        }
        return refs;
    }

    private long maxBytesForCategory(Category category) {
        return switch (category) {
            case MOVIE_POSTER -> maxPosterBytes;
            case MOVIE_TRAILER -> maxTrailerBytes;
            case BANNER -> maxBannerBytes;
            case AVATAR -> maxAvatarBytes;
            case CINEMA_COVER, CINEMA_GALLERY, AUDITORIUM, PROMOTION, CONCESSION -> maxGalleryBytes;
        };
    }

    private static String prefixForCategory(Category category) {
        return switch (category) {
            case MOVIE_POSTER -> "movies/posters/";
            case MOVIE_TRAILER -> "movies/trailers/";
            case BANNER -> "banners/images/";
            case CINEMA_COVER -> "cinemas/covers/";
            case CINEMA_GALLERY -> "cinemas/galleries/";
            case AUDITORIUM -> "auditoriums/images/";
            case PROMOTION -> "promotions/";
            case CONCESSION -> "concessions/combos/";
            case AVATAR -> "users/avatars/";
        };
    }

    private static String normalizeMime(String mime) {
        if (mime == null) return "";
        String m = mime.trim().toLowerCase(Locale.ROOT);
        if ("image/jpg".equals(m)) return "image/jpeg";
        return m;
    }

    private static void validateMimeForType(String mime, MediaType type) {
        if (type == MediaType.IMAGE) {
            if (!Set.of("image/jpeg", "image/png", "image/webp").contains(mime)) {
                throw new IllegalArgumentException("Ảnh chỉ hỗ trợ định dạng JPEG, PNG hoặc WebP.");
            }
        } else {
            if (!Set.of("video/mp4", "video/webm").contains(mime)) {
                throw new IllegalArgumentException("Video chỉ hỗ trợ định dạng MP4 hoặc WebM.");
            }
        }
    }

    private static String extensionForMime(String mime) {
        return switch (mime) {
            case "image/jpeg" -> "jpg";
            case "image/png" -> "png";
            case "image/webp" -> "webp";
            case "video/mp4" -> "mp4";
            case "video/webm" -> "webm";
            default -> "bin";
        };
    }

    private static String sanitizeFilename(String filename) {
        if (filename == null || filename.isBlank()) return "media-file";
        return filename.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private static boolean matchesSignature(byte[] bytes, MediaType type, String mime) {
        if (bytes == null || bytes.length < 12) return false;
        if (type == MediaType.IMAGE) {
            if ("image/jpeg".equals(mime)) {
                return (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF;
            }
            if ("image/png".equals(mime)) {
                return (bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47;
            }
            if ("image/webp".equals(mime)) {
                return bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                        && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
            }
            return false;
        }
        // MP4: 'ftyp' at offset 4; WebM: 1A 45 DF A3
        if ("video/mp4".equals(mime)) {
            return bytes[4] == 'f' && bytes[5] == 't' && bytes[6] == 'y' && bytes[7] == 'p';
        }
        if ("video/webm".equals(mime)) {
            return (bytes[0] & 0xFF) == 0x1A && (bytes[1] & 0xFF) == 0x45
                    && (bytes[2] & 0xFF) == 0xDF && (bytes[3] & 0xFF) == 0xA3;
        }
        return false;
    }
}
