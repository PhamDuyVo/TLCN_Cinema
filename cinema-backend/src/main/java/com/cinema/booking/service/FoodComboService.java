package com.cinema.booking.service;

import com.cinema.booking.entity.CinemaComboAvailability;
import com.cinema.booking.entity.FoodCombo;
import com.cinema.booking.entity.Showtime;
import com.cinema.booking.repository.CinemaComboAvailabilityRepository;
import com.cinema.booking.repository.FoodComboRepository;
import com.cinema.booking.repository.ShowtimeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FoodComboService {

    private final FoodComboRepository foodComboRepository;
    private final CinemaComboAvailabilityRepository cinemaComboAvailabilityRepository;
    private final ShowtimeRepository showtimeRepository;

    public List<FoodCombo> getAllCombos() {
        return getAllCombos(null, null);
    }

    public List<FoodCombo> getAllCombos(Long cinemaId, Long showtimeId) {
        Long resolvedCinemaId = cinemaId;
        if (resolvedCinemaId == null && showtimeId != null) {
            resolvedCinemaId = showtimeRepository.findById(showtimeId)
                    .map(Showtime::getHall)
                    .map(h -> h.getCinemaId())
                    .orElse(null);
        }

        List<FoodCombo> activeGlobal = foodComboRepository.findByStatusAndIsAvailableTrue("active");
        if (resolvedCinemaId == null) {
            return activeGlobal;
        }

        Set<Long> disabledAtCinema = cinemaComboAvailabilityRepository.findByCinemaId(resolvedCinemaId).stream()
                .filter(row -> !Boolean.TRUE.equals(row.getIsAvailable()))
                .map(CinemaComboAvailability::getComboId)
                .collect(Collectors.toSet());

        if (disabledAtCinema.isEmpty()) {
            return activeGlobal;
        }

        return activeGlobal.stream()
                .filter(c -> !disabledAtCinema.contains(c.getId()))
                .toList();
    }

    public boolean isComboAvailableAtCinema(FoodCombo combo, Long cinemaId) {
        if (combo == null
                || !"active".equalsIgnoreCase(combo.getStatus())
                || !Boolean.TRUE.equals(foodComboRepository.isAvailable(combo.getId()))) {
            return false;
        }
        if (cinemaId == null) {
            return true;
        }
        return cinemaComboAvailabilityRepository.findByCinemaIdAndComboId(cinemaId, combo.getId())
                .map(row -> Boolean.TRUE.equals(row.getIsAvailable()))
                .orElse(true);
    }
}
