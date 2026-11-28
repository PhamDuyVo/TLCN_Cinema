package com.cinema.booking.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "media_assets")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MediaAsset {

    public enum MediaType {
        IMAGE, VIDEO
    }

    public enum Status {
        PENDING, UPLOADING, VALIDATING, READY, FAILED, DELETED
    }

    public enum Category {
        MOVIE_POSTER,
        MOVIE_TRAILER,
        BANNER,
        CINEMA_COVER,
        CINEMA_GALLERY,
        AUDITORIUM,
        PROMOTION,
        CONCESSION,
        AVATAR
    }

    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "storage_provider", nullable = false, length = 30)
    @Builder.Default
    private String storageProvider = "s3";

    @Column(nullable = false, length = 150)
    private String bucket;

    @Column(name = "object_key", nullable = false, unique = true, length = 500)
    private String objectKey;

    @Column(name = "original_filename", nullable = false, length = 255)
    private String originalFilename;

    @Column(name = "display_name", nullable = false, length = 255)
    private String displayName;

    @Column(name = "content_type", nullable = false, length = 120)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes;

    @Enumerated(EnumType.STRING)
    @Column(name = "media_type", nullable = false, length = 20)
    private MediaType mediaType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private Status status = Status.PENDING;

    @Column(name = "duration_seconds")
    private Integer durationSeconds;

    @Column(name = "alt_text", length = 255)
    private String altText;

    @Column(length = 500)
    private String caption;

    @Column(name = "uploaded_by")
    private Long uploadedBy;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
