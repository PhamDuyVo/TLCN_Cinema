package com.cinema.booking.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "movies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Movie {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "original_title", length = 200)
    private String originalTitle;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;

    @Column(name = "release_date", nullable = false)
    private LocalDate releaseDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "age_rating", length = 10)
    @Builder.Default
    private String ageRating = "P";

    @Column(length = 100)
    private String country;

    @Column(length = 100)
    private String language;

    @Column(name = "poster_url", length = 500)
    private String posterUrl;

    @Column(name = "poster_media_asset_id", length = 36)
    private String posterMediaAssetId;

    @Column(name = "banner_url", length = 500)
    private String bannerUrl;

    @Column(name = "trailer_url", length = 500)
    private String trailerUrl;

    @Column(name = "trailer_source_type", length = 20)
    @Builder.Default
    private String trailerSourceType = "YOUTUBE"; // NONE, YOUTUBE, S3

    @Column(name = "trailer_youtube_video_id", length = 32)
    private String trailerYoutubeVideoId;

    @Column(name = "trailer_youtube_url", length = 500)
    private String trailerYoutubeUrl;

    @Column(name = "trailer_media_asset_id", length = 36)
    private String trailerMediaAssetId;

    @Column(name = "trailer_duration")
    private Integer trailerDuration;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 150)
    private String director;

    @Column(name = "cast_names", length = 500)
    private String cast;

    @Column(length = 20)
    @Builder.Default
    private String status = "now_showing"; // now_showing, coming_soon, ended

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
            name = "movie_genres",
            joinColumns = @JoinColumn(name = "movie_id"),
            inverseJoinColumns = @JoinColumn(name = "genre_id")
    )
    @Builder.Default
    private Set<Genre> genres = new HashSet<>();

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
