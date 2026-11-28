package com.cinema.booking.service;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Set;
import java.util.UUID;

/**
 * Local disk storage service for cinema cover and gallery images.
 * Designed as an isolated service so storage providers (e.g. S3) can be swapped later.
 */
@Service
public class CinemaStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024; // 5MB
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
    );

    private final Path uploadRoot = Paths.get("uploads", "cinemas").toAbsolutePath().normalize();

    public String storeCinemaImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp ảnh hợp lệ.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("Kích thước ảnh không được vượt quá 5MB.");
        }

        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        if (!ALLOWED_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException("Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WEBP.");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new IllegalArgumentException("Không thể đọc nội dung tệp ảnh.");
        }

        String ext = detectImageExtension(bytes);
        if (ext == null) {
            throw new IllegalArgumentException("Nội dung tệp không phải ảnh JPG, PNG hoặc WEBP hợp lệ.");
        }

        try {
            Files.createDirectories(uploadRoot);
            String filename = UUID.randomUUID() + "." + ext;
            Path target = uploadRoot.resolve(filename).normalize();
            if (!target.startsWith(uploadRoot)) {
                throw new IllegalArgumentException("Đường dẫn lưu trữ không hợp lệ.");
            }
            Files.write(target, bytes);
            return "/api/uploads/cinemas/" + filename;
        } catch (IOException e) {
            throw new IllegalStateException("Không thể lưu tệp ảnh lên máy chủ.", e);
        }
    }

    public void deleteLocalImageIfManaged(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("/api/uploads/cinemas/")) {
            return;
        }
        String filename = imageUrl.substring("/api/uploads/cinemas/".length());
        if (filename.isBlank() || filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            return;
        }
        try {
            Path target = uploadRoot.resolve(filename).normalize();
            if (target.startsWith(uploadRoot)) {
                Files.deleteIfExists(target);
            }
        } catch (IOException ignored) {
            // Best-effort cleanup after DB removal
        }
    }

    private static String detectImageExtension(byte[] bytes) {
        if (bytes.length < 12) return null;
        // JPEG: FF D8 FF
        if ((bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if ((bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
            return "png";
        }
        // WEBP: RIFF....WEBP
        if (bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            return "webp";
        }
        return null;
    }
}
