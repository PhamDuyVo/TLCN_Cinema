package com.cinema.booking.controller;

import com.cinema.booking.dto.ApiResponse;
import com.cinema.booking.dto.MyCinemaDtos.WatchlistMovieDto;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.WatchlistService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/watchlist")
@RequiredArgsConstructor
public class WatchlistController {

    private final WatchlistService watchlistService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<WatchlistMovieDto>>> getWatchlist(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(watchlistService.getWatchlist(principal.getId())));
    }

    @GetMapping("/ids")
    public ResponseEntity<ApiResponse<List<Long>>> getWatchlistIds(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(watchlistService.getWatchlistMovieIds(principal.getId())));
    }

    @PostMapping("/{movieId}")
    public ResponseEntity<ApiResponse<WatchlistMovieDto>> addToWatchlist(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long movieId
    ) {
        WatchlistMovieDto dto = watchlistService.addMovie(principal.getId(), movieId);
        return ResponseEntity.ok(ApiResponse.success("Đã thêm phim vào danh sách muốn xem.", dto));
    }

    @DeleteMapping("/{movieId}")
    public ResponseEntity<ApiResponse<String>> removeFromWatchlist(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long movieId
    ) {
        watchlistService.removeMovie(principal.getId(), movieId);
        return ResponseEntity.ok(ApiResponse.success("Đã bỏ phim khỏi danh sách muốn xem."));
    }
}
