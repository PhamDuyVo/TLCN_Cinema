package com.cinema.booking.config;

import com.cinema.booking.entity.*;
import com.cinema.booking.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Safe, idempotent demo data & test account seeder.
 * Never deletes or overwrites existing records.
 */
@Component
@RequiredArgsConstructor
public class DemoDataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final CinemaRepository cinemaRepository;
    private final CinemaImageRepository cinemaImageRepository;
    private final HallRepository hallRepository;
    private final MovieRepository movieRepository;
    private final ShowtimeRepository showtimeRepository;
    private final SeatRepository seatRepository;
    private final ShowtimeSeatRepository showtimeSeatRepository;
    private final FoodComboRepository foodComboRepository;
    private final PromotionRepository promotionRepository;
    private final BannerRepository bannerRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        seedTestAccounts();
        enrichCinemaMetadata();
        seedCombosAndPromotions();
        seedBanners();
        seedUpcomingShowtimes();
    }

    private void seedTestAccounts() {
        createUserIfMissing("admin@utecinema.vn", "Quản trị viên UTE", "0901000001", "Admin@123", User.UserRole.ADMIN, null);
        Long firstCinemaId = cinemaRepository.findAll().stream().findFirst().map(Cinema::getId).orElse(null);
        if (firstCinemaId != null) {
            createUserIfMissing("staff@utecinema.vn", "Nhân viên Quầy UTE", "0901000002", "Staff@123", User.UserRole.STAFF, firstCinemaId);
        }
        createUserIfMissing("khachhang@utecinema.vn", "Khách hàng Demo", "0901000003", "Customer@123", User.UserRole.CUSTOMER, null);
    }

    private void createUserIfMissing(String email, String fullName, String phone, String rawPassword, User.UserRole role, Long cinemaId) {
        if (userRepository.findByEmail(email).isPresent()) return;
        String safePhone = (phone != null && userRepository.existsByPhone(phone)) ? null : phone;
        userRepository.save(User.builder()
                .email(email)
                .fullName(fullName)
                .phone(safePhone)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .role(role)
                .cinemaId(cinemaId)
                .status(User.UserStatus.ACTIVE)
                .build());
    }

    private void enrichCinemaMetadata() {
        double[][] hcmcCoords = {
                {10.8038, 106.7147}, // Bình Thạnh / Hàng Xanh
                {10.8700, 106.8030}, // Thủ Đức / Làng Đại Học
                {10.7769, 106.7009}, // Quận 1 / Trung tâm
                {10.7327, 106.7219}, // Quận 7 / Phú Mỹ Hưng
                {10.8507, 106.7719}, // Thủ Đức / Võ Văn Ngân
        };
        List<Cinema> cinemas = cinemaRepository.findAll();
        for (int i = 0; i < cinemas.size(); i++) {
            Cinema c = cinemas.get(i);
            boolean changed = false;
            if (c.getLatitude() == null || c.getLongitude() == null) {
                double[] pt = hcmcCoords[i % hcmcCoords.length];
                c.setLatitude(pt[0]);
                c.setLongitude(pt[1]);
                changed = true;
            }
            if (c.getOpeningHours() == null || c.getOpeningHours().isBlank()) {
                c.setOpeningHours("08:30 - 23:45 (Hàng ngày)");
                changed = true;
            }
            if (c.getAmenities() == null || c.getAmenities().isBlank()) {
                c.setAmenities("Dolby Atmos, Màn chiếu Laser 4K, Ghế đôi Sweetbox, Bãi đỗ xe rộng rãi");
                changed = true;
            }
            if (c.getDescription() == null || c.getDescription().isBlank()) {
                c.setDescription("Cụm rạp tiêu chuẩn điện ảnh hiện đại thuộc hệ thống UTE Cinema tại " + c.getCity()
                        + ", trang bị hệ thống âm thanh vòm sống động và không gian sảnh chờ kiến trúc tối giản.");
                changed = true;
            }
            if (changed) {
                cinemaRepository.save(c);
            }
            if (cinemaImageRepository.findByCinemaIdOrderByDisplayOrderAscIdAsc(c.getId()).isEmpty()) {
                cinemaImageRepository.saveAll(List.of(
                        CinemaImage.builder()
                                .cinemaId(c.getId())
                                .imageUrl("/images/cinema-hall-editorial.jpg")
                                .caption("Phòng chiếu màn hình lớn chuẩn Laser 4K tại " + c.getName())
                                .displayOrder(1)
                                .build(),
                        CinemaImage.builder()
                                .cinemaId(c.getId())
                                .imageUrl("/images/concession-combo-banner.jpg")
                                .caption("Quầy bắp nước Concession & khu vực chờ hiện đại")
                                .displayOrder(2)
                                .build(),
                        CinemaImage.builder()
                                .cinemaId(c.getId())
                                .imageUrl("/images/auth-cinema-backdrop.jpg")
                                .caption("Không gian sảnh đón khách sang trọng của " + c.getName())
                                .displayOrder(3)
                                .build()
                ));
            }
        }
    }

    private void seedCombosAndPromotions() {
        if (foodComboRepository.count() == 0) {
            foodComboRepository.save(FoodCombo.builder()
                    .name("Combo Bắp Nước Solo")
                    .description("1 Bắp rang bơ lớn + 1 Nước ngọt cỡ lớn")
                    .price(new BigDecimal("79000"))
                    .status("active")
                    .build());
            foodComboRepository.save(FoodCombo.builder()
                    .name("Combo Đôi Điện Ảnh")
                    .description("1 Bắp caramel lớn + 2 Nước ngọt cỡ lớn")
                    .price(new BigDecimal("119000"))
                    .status("active")
                    .build());
            foodComboRepository.save(FoodCombo.builder()
                    .name("Combo Gia Đình UTE")
                    .description("2 Bắp lớn (Bơ / Caramel) + 4 Nước ngọt")
                    .price(new BigDecimal("199000"))
                    .status("active")
                    .build());
        }
        if (promotionRepository.count() == 0) {
            promotionRepository.save(Promotion.builder()
                    .code("UTEDEMO20")
                    .description("Giảm 20% tổng giá trị đơn vé và combo đặt trực tuyến.")
                    .discountType("percent")
                    .discountValue(new BigDecimal("20"))
                    .maxDiscountAmount(new BigDecimal("60000"))
                    .startDate(LocalDateTime.now().minusDays(1))
                    .endDate(LocalDateTime.now().plusDays(60))
                    .usageLimit(500)
                    .status("active")
                    .build());
            promotionRepository.save(Promotion.builder()
                    .code("IMAX50K")
                    .description("Giảm 50.000đ trải nghiệm phòng chiếu đặc biệt (đơn từ 200.000đ).")
                    .discountType("fixed")
                    .discountValue(new BigDecimal("50000"))
                    .startDate(LocalDateTime.now().minusDays(1))
                    .endDate(LocalDateTime.now().plusDays(60))
                    .usageLimit(500)
                    .status("active")
                    .build());
        }
    }

    private void seedBanners() {
        if (bannerRepository.count() == 0) {
            bannerRepository.save(Banner.builder()
                    .title("Trải nghiệm điện ảnh chuẩn IMAX & Dolby Atmos")
                    .subtitle("Đặt vé trực tuyến giữ ghế 5 phút, xem góc nhìn 3D POV thực tế tại UTE Cinema.")
                    .ctaLabel("Khám phá phim")
                    .targetUrl("/movies")
                    .imageUrl("/images/cinema-hall-editorial.jpg")
                    .displayOrder(1)
                    .status("active")
                    .build());
            bannerRepository.save(Banner.builder()
                    .title("Ưu đãi Combo Bắp Nước & Thành viên mới")
                    .subtitle("Nhập mã UTEDEMO20 để được giảm ngay 20% cho đơn đặt vé trực tuyến.")
                    .ctaLabel("Xem ưu đãi")
                    .targetUrl("/promotions")
                    .imageUrl("/images/concession-combo-banner.jpg")
                    .displayOrder(2)
                    .status("active")
                    .build());
        }
    }

    private void seedUpcomingShowtimes() {
        LocalDateTime now = LocalDateTime.now();
        long upcomingCount = showtimeRepository.findAll().stream()
                .filter(s -> s.getStartTime() != null && s.getStartTime().isAfter(now))
                .count();
        if (upcomingCount >= 6) return;

        List<Movie> movies = movieRepository.findByStatus("now_showing");
        if (movies.isEmpty()) return;
        List<Hall> halls = hallRepository.findAll().stream()
                .filter(h -> "active".equalsIgnoreCase(h.getStatus()))
                .toList();
        if (halls.isEmpty()) return;

        int[] hours = {10, 14, 19, 21};
        LocalDate today = LocalDate.now();
        for (int dayOffset = 0; dayOffset < 3; dayOffset++) {
            LocalDate d = today.plusDays(dayOffset);
            for (int mIdx = 0; mIdx < Math.min(movies.size(), 4); mIdx++) {
                Movie movie = movies.get(mIdx);
                Hall hall = halls.get((mIdx + dayOffset) % halls.size());
                int hour = hours[(mIdx + dayOffset) % hours.length];
                LocalDateTime start = d.atTime(hour, 15);
                if (!start.isAfter(now.plusMinutes(20))) continue;

                int dur = movie.getDurationMinutes() != null ? movie.getDurationMinutes() : 120;
                Showtime saved = showtimeRepository.save(Showtime.builder()
                        .movie(movie)
                        .hall(hall)
                        .startTime(start)
                        .endTime(start.plusMinutes(dur))
                        .basePrice(new BigDecimal("95000"))
                        .status("scheduled")
                        .build());

                List<Seat> hallSeats = seatRepository.findByHallIdOrderBySeatRowAscSeatColAsc(hall.getId());
                for (Seat seat : hallSeats) {
                    showtimeSeatRepository.save(ShowtimeSeat.builder()
                            .showtimeId(saved.getId())
                            .seatId(seat.getId())
                            .status("AVAILABLE")
                            .build());
                }
            }
        }
    }
}
