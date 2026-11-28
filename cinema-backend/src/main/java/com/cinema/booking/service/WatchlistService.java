package com.cinema.booking.service;

import com.cinema.booking.dto.MyCinemaDtos.WatchlistMovieDto;
import com.cinema.booking.entity.Genre;
import com.cinema.booking.entity.Movie;
import com.cinema.booking.entity.WatchlistItem;
import com.cinema.booking.repository.MovieRepository;
import com.cinema.booking.repository.WatchlistRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class WatchlistService {

    private final WatchlistRepository watchlistRepository;
    private final MovieRepository movieRepository;
    private final MediaAssetService mediaAssetService;

    @Transactional(readOnly = true)
    public List<WatchlistMovieDto> getWatchlist(Long userId) {
        HoldService.requireUser(userId);
        return watchlistRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Long> getWatchlistMovieIds(Long userId) {
        HoldService.requireUser(userId);
        return watchlistRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(item -> item.getMovie().getId())
                .toList();
    }

    @Transactional
    public WatchlistMovieDto addMovie(Long userId, Long movieId) {
        HoldService.requireUser(userId);
        Movie movie = movieRepository.findById(movieId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phim."));

        WatchlistItem item = watchlistRepository.findByUserIdAndMovieId(userId, movieId)
                .orElseGet(() -> watchlistRepository.save(
                        WatchlistItem.builder()
                                .userId(userId)
                                .movie(movie)
                                .build()
                ));
        return toDto(item);
    }

    @Transactional
    public void removeMovie(Long userId, Long movieId) {
        HoldService.requireUser(userId);
        watchlistRepository.deleteByUserIdAndMovieId(userId, movieId);
    }

    public WatchlistMovieDto toDto(WatchlistItem item) {
        Movie m = item.getMovie();
        String poster = mediaAssetService.resolveMediaUrl(m.getPosterMediaAssetId(), m.getPosterUrl());
        String trailer = m.getTrailerMediaAssetId() != null
                ? mediaAssetService.resolveMediaUrl(m.getTrailerMediaAssetId(), m.getTrailerUrl())
                : (m.getTrailerYoutubeUrl() != null && !m.getTrailerYoutubeUrl().isBlank() ? m.getTrailerYoutubeUrl() : m.getTrailerUrl());
        return WatchlistMovieDto.builder()
                .movieId(m.getId())
                .title(m.getTitle())
                .originalTitle(m.getOriginalTitle())
                .posterUrl(poster)
                .trailerUrl(trailer)
                .ageRating(m.getAgeRating())
                .durationMinutes(m.getDurationMinutes())
                .releaseDate(m.getReleaseDate())
                .status(m.getStatus())
                .genres(m.getGenres().stream().map(Genre::getName).sorted().toList())
                .addedAt(item.getCreatedAt())
                .build();
    }
}
