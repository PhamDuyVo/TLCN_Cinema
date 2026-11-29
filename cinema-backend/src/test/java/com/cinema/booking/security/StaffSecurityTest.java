package com.cinema.booking.security;

import com.cinema.booking.config.SecurityConfig;
import com.cinema.booking.controller.StaffController;
import com.cinema.booking.dto.StaffDtos.StaffProfileDto;
import com.cinema.booking.entity.User;
import com.cinema.booking.service.StaffService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(StaffController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class StaffSecurityTest {

    @Autowired
    MockMvc mvc;

    @MockBean
    JwtTokenProvider tokens;

    @MockBean
    CustomUserDetailsService users;

    @MockBean
    StaffService staffService;

    @Test
    void anonymousCannotAccessStaffEndpoints() throws Exception {
        mvc.perform(get("/staff/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/staff/pos/showtimes")).andExpect(status().isUnauthorized());
    }

    @Test
    void customerCannotAccessStaffEndpoints() throws Exception {
        when(tokens.validateAccessToken("cust")).thenReturn(true);
        when(tokens.getEmailFromToken("cust")).thenReturn("cust@example.com");
        when(users.loadUserByUsername("cust@example.com")).thenReturn(UserPrincipal.create(
                User.builder().id(10L).email("cust@example.com").role(User.UserRole.CUSTOMER).build()));

        mvc.perform(get("/staff/me").header("Authorization", "Bearer cust"))
                .andExpect(status().isForbidden());
    }

    @Test
    void staffCanAccessStaffEndpoints() throws Exception {
        when(tokens.validateAccessToken("staff")).thenReturn(true);
        when(tokens.getEmailFromToken("staff")).thenReturn("staff@example.com");
        when(users.loadUserByUsername("staff@example.com")).thenReturn(UserPrincipal.create(
                User.builder().id(20L).email("staff@example.com").role(User.UserRole.STAFF).cinemaId(1L).build()));
        when(staffService.getProfile(20L, null)).thenReturn(
                StaffProfileDto.builder().staffId(20L).cinemaId(1L).cinemaName("UTE Cinema").build());

        mvc.perform(get("/staff/me").header("Authorization", "Bearer staff"))
                .andExpect(status().isOk());
    }
}
