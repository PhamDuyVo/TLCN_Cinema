package com.cinema.booking.controller;

import com.cinema.booking.config.SecurityConfig;
import com.cinema.booking.dto.AiChatDtos.ChatResponse;
import com.cinema.booking.entity.User;
import com.cinema.booking.security.CustomUserDetailsService;
import com.cinema.booking.security.JwtAuthenticationFilter;
import com.cinema.booking.security.JwtTokenProvider;
import com.cinema.booking.security.UserPrincipal;
import com.cinema.booking.service.ai.AiChatService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AiChatController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class AiChatSecurityTest {

    @Autowired MockMvc mvc;
    @MockBean JwtTokenProvider tokens;
    @MockBean CustomUserDetailsService users;
    @MockBean AiChatService aiChatService;

    @Test
    void guestCanChatPubliclyButCannotAccessHistory() throws Exception {
        when(aiChatService.chat(isNull(), any())).thenReturn(ChatResponse.builder()
                .reply("Xin chào!")
                .intent("GREETING")
                .provider("mock-gemini")
                .cards(List.of())
                .actions(List.of())
                .quickReplies(List.of())
                .build());

        mvc.perform(post("/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.intent").value("GREETING"));

        mvc.perform(get("/ai/history")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/ai/history")).andExpect(status().isUnauthorized());
    }

    @Test
    void customerCanChatAndManageOwnHistory() throws Exception {
        when(tokens.validateAccessToken("cust")).thenReturn(true);
        when(tokens.getEmailFromToken("cust")).thenReturn("cust@example.com");
        when(users.loadUserByUsername("cust@example.com")).thenReturn(UserPrincipal.create(
                User.builder().id(12L).email("cust@example.com").role(User.UserRole.CUSTOMER).status(User.UserStatus.ACTIVE).build()
        ));
        when(aiChatService.chat(eq(12L), any())).thenReturn(ChatResponse.builder()
                .reply("Đây là vé của bạn")
                .intent("MY_TICKETS")
                .provider("mock-gemini")
                .build());
        when(aiChatService.getHistory(12L, null)).thenReturn(List.of());

        mvc.perform(post("/ai/chat")
                        .header("Authorization", "Bearer cust")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Vé của tôi\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("MY_TICKETS"));

        mvc.perform(get("/ai/history").header("Authorization", "Bearer cust"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mvc.perform(delete("/ai/history").header("Authorization", "Bearer cust"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void staffAndAdminAreForbiddenFromCustomerChatbotEndpoints() throws Exception {
        for (User.UserRole role : List.of(User.UserRole.STAFF, User.UserRole.ADMIN)) {
            String token = role.name().toLowerCase();
            String email = token + "@example.com";
            when(tokens.validateAccessToken(token)).thenReturn(true);
            when(tokens.getEmailFromToken(token)).thenReturn(email);
            when(users.loadUserByUsername(email)).thenReturn(UserPrincipal.create(
                    User.builder().id(99L).email(email).role(role).status(User.UserStatus.ACTIVE).build()
            ));

            mvc.perform(post("/ai/chat")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"message\":\"Xin chào\"}"))
                    .andExpect(status().isForbidden());

            mvc.perform(get("/ai/history")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(aiChatService);
    }
}
