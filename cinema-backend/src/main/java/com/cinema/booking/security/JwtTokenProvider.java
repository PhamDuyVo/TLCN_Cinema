package com.cinema.booking.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtTokenProvider {

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Value("${app.jwt.expiration-ms:86400000}")
    private long jwtExpirationMs;

    @Value("${app.jwt.refresh-expiration-ms:604800000}")
    private long jwtRefreshExpirationMs;

    private SecretKey getSigningKey() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateAccessToken(String email, String role) {
        return generateAccessToken(email, role, 1, null);
    }

    public String generateAccessToken(String email, String role, Integer tokenVersion, String sessionId) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + jwtExpirationMs);

        JwtBuilder builder = Jwts.builder()
                .subject(email)
                .claim("role", role)
                .claim("tv", tokenVersion != null ? tokenVersion : 1)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey());
        if (sessionId != null && !sessionId.isBlank()) {
            builder.claim("sid", sessionId);
        }
        return builder.compact();
    }

    public String generateRefreshToken(String email) {
        return generateRefreshToken(email, 1, null);
    }

    public String generateRefreshToken(String email, Integer tokenVersion, String sessionId) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + jwtRefreshExpirationMs);

        JwtBuilder builder = Jwts.builder()
                .subject(email)
                .claim("type", "REFRESH")
                .claim("tv", tokenVersion != null ? tokenVersion : 1)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey());
        if (sessionId != null && !sessionId.isBlank()) {
            builder.claim("sid", sessionId);
        }
        return builder.compact();
    }

    public Integer getTokenVersionFromToken(String token) {
        Object tv = claims(token).get("tv");
        if (tv instanceof Number num) {
            return num.intValue();
        }
        return null;
    }

    public String getSessionIdFromToken(String token) {
        Object sid = claims(token).get("sid");
        return sid instanceof String s ? s : null;
    }

    public String getEmailFromToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();

        return claims.getSubject();
    }

    public boolean validateAccessToken(String token) {
        if (!validateToken(token)) return false;
        Claims claims = claims(token);
        return claims.getSubject() != null && claims.get("type") == null
                && claims.get("role") instanceof String;
    }

    public boolean validateRefreshToken(String token) {
        return validateToken(token) && "REFRESH".equals(claims(token).get("type"));
    }

    private Claims claims(String token) {
        return Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(token).getPayload();
    }

    public boolean validateToken(String token) {
        try {
            Jwts.parser()
                    .verifyWith(getSigningKey())
                    .build()
                    .parseSignedClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }
}
