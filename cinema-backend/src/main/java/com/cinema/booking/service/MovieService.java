package com.cinema.booking.service;

import com.cinema.booking.dto.MovieDtos.MovieDetailDto;
import com.cinema.booking.entity.Genre;
import com.cinema.booking.entity.Movie;
import com.cinema.booking.repository.MovieRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MovieService {

    private final MovieRepository movieRepository;
    private final MediaService mediaService;
    private final MediaAssetService mediaAssetService;
    private final jakarta.persistence.EntityManager entityManager;

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public MovieDetailDto saveMovie(Long id, Movie input) {
        if (input.getTitle() == null || input.getTitle().isBlank() || input.getTitle().length() > 200
                || input.getDurationMinutes() == null || input.getDurationMinutes() <= 0 || input.getReleaseDate() == null
                || (input.getEndDate() != null && input.getEndDate().isBefore(input.getReleaseDate()))
                || !java.util.Set.of("now_showing", "coming_soon", "ended").contains(input.getStatus() == null ? "" : input.getStatus()))
            throw new IllegalArgumentException("Thông tin phim không hợp lệ");
        Movie movie = id == null ? new Movie() : entityManager.find(Movie.class, id, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (movie == null) throw new IllegalArgumentException("Phim không tồn tại");
        movie.setTitle(input.getTitle().trim());
        movie.setOriginalTitle(input.getOriginalTitle());
        movie.setDurationMinutes(input.getDurationMinutes());
        movie.setReleaseDate(input.getReleaseDate());
        movie.setEndDate(input.getEndDate());
        movie.setAgeRating(input.getAgeRating());
        movie.setDescription(input.getDescription());
        movie.setDirector(input.getDirector());
        movie.setCast(input.getCast());
        movie.setCountry(input.getCountry());
        movie.setLanguage(input.getLanguage());
        movie.setStatus(input.getStatus());

        // Poster media (S3 MediaAsset or legacy URL)
        if (input.getPosterMediaAssetId() != null) {
            String aid = input.getPosterMediaAssetId().trim();
            movie.setPosterMediaAssetId(aid.isEmpty() ? null : aid);
        }
        if (input.getPosterUrl() != null && !input.getPosterUrl().isBlank()) {
            movie.setPosterUrl(input.getPosterUrl().trim());
        }

        // Dual-source Trailer (NONE | YOUTUBE | S3)
        if (input.getTrailerSourceType() != null) {
            String srcType = input.getTrailerSourceType().trim().toUpperCase();
            if (!java.util.Set.of("NONE", "YOUTUBE", "S3").contains(srcType)) {
                throw new IllegalArgumentException("Nguồn trailer phải là NONE, YOUTUBE hoặc S3");
            }
            movie.setTrailerSourceType(srcType);
            if ("NONE".equals(srcType)) {
                movie.setTrailerUrl(null);
                movie.setTrailerYoutubeUrl(null);
                movie.setTrailerYoutubeVideoId(null);
                movie.setTrailerMediaAssetId(null);
                movie.setTrailerDuration(null);
            } else if ("YOUTUBE".equals(srcType)) {
                String ytUrl = input.getTrailerYoutubeUrl() != null ? input.getTrailerYoutubeUrl() : input.getTrailerUrl();
                String ytId = extractYoutubeId(ytUrl);
                if (ytId == null) {
                    throw new IllegalArgumentException("Đường dẫn YouTube không hợp lệ.");
                }
                movie.setTrailerYoutubeVideoId(ytId);
                movie.setTrailerYoutubeUrl("https://www.youtube.com/watch?v=" + ytId);
                movie.setTrailerUrl("https://www.youtube.com/watch?v=" + ytId);
            } else if ("S3".equals(srcType)) {
                String tAssetId = input.getTrailerMediaAssetId();
                if (tAssetId == null || tAssetId.isBlank()) {
                    throw new IllegalArgumentException("Vui lòng chọn hoặc tải lên video trailer S3.");
                }
                movie.setTrailerMediaAssetId(tAssetId.trim());
                movie.setTrailerDuration(input.getTrailerDuration());
                movie.setTrailerUrl("media:" + tAssetId.trim());
            }
        } else if (input.getTrailerUrl() != null) {
            movie.setTrailerUrl(input.getTrailerUrl());
        }

        return mapToDto(movieRepository.save(movie));
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public void deleteMovie(Long id) {
        mediaService.retireMovie(id);
        movieRepository.deleteById(id);
        movieRepository.flush(); // FK failures roll back retirement as well as movie deletion.
    }


    public List<MovieDetailDto> getAllMovies(String status) {
        List<Movie> movies;
        if (status != null && !status.isBlank() && !status.equalsIgnoreCase("all")) {
            movies = movieRepository.findByStatus(status);
        } else {
            movies = movieRepository.findAll();
        }
        return movies.stream().map(this::mapToDto).collect(Collectors.toList());
    }

    public MovieDetailDto getMovieById(Long id) {
        Movie movie = movieRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phim với ID: " + id));
        return mapToDto(movie);
    }

    public MovieDetailDto mapToDto(Movie m) {
        String resolvedPoster = mediaAssetService.resolveMediaUrl(m.getPosterMediaAssetId(), m.getPosterUrl());
        String sourceType = m.getTrailerSourceType();
        if (sourceType == null || sourceType.isBlank()) {
            if (m.getTrailerMediaAssetId() != null && !m.getTrailerMediaAssetId().isBlank()) sourceType = "S3";
            else if (m.getTrailerUrl() != null && !m.getTrailerUrl().isBlank()) sourceType = "YOUTUBE";
            else sourceType = "NONE";
        }
        String resolvedTrailer = "S3".equalsIgnoreCase(sourceType)
                ? mediaAssetService.resolveMediaUrl(m.getTrailerMediaAssetId(), m.getTrailerUrl())
                : "NONE".equalsIgnoreCase(sourceType)
                ? null
                : (m.getTrailerYoutubeUrl() != null && !m.getTrailerYoutubeUrl().isBlank()
                    ? m.getTrailerYoutubeUrl()
                    : m.getTrailerUrl());

        return MovieDetailDto.builder()
                .id(m.getId())
                .title(m.getTitle())
                .originalTitle(m.getOriginalTitle())
                .durationMinutes(m.getDurationMinutes())
                .releaseDate(m.getReleaseDate())
                .endDate(m.getEndDate())
                .ageRating(m.getAgeRating())
                .posterUrl(resolvedPoster)
                .posterMediaAssetId(m.getPosterMediaAssetId())
                .bannerUrl(m.getBannerUrl())
                .trailerUrl(resolvedTrailer)
                .trailerSourceType(sourceType)
                .trailerYoutubeVideoId(m.getTrailerYoutubeVideoId() != null ? m.getTrailerYoutubeVideoId() : extractYoutubeId(resolvedTrailer))
                .trailerYoutubeUrl(m.getTrailerYoutubeUrl())
                .trailerMediaAssetId(m.getTrailerMediaAssetId())
                .trailerDuration(m.getTrailerDuration())
                .description(m.getDescription())
                .director(m.getDirector())
                .cast(m.getCast())
                .country(m.getCountry())
                .language(m.getLanguage())
                .status(m.getStatus())
                .genres(m.getGenres().stream().map(Genre::getName).collect(Collectors.toList()))
                .build();
    }

    private static String extractYoutubeId(String url) {
        if (url == null || url.isBlank()) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("(?:youtu\\.be/|youtube\\.com/(?:embed/|v/|watch\\?v=|watch\\?.+&v=))([\\w-]{11})")
                .matcher(url);
        return m.find() ? m.group(1) : null;
    }
}
