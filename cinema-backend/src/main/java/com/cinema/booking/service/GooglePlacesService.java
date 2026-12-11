package com.cinema.booking.service;

import com.cinema.booking.entity.Cinema;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
@Slf4j
public class GooglePlacesService {

    private final ObjectMapper objectMapper;

    @Value("${app.google.places-api-key:}")
    private String apiKey;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private record CachedResult(Map<String, Object> data, long expiresAt) {}
    private final Map<Long, CachedResult> cache = new ConcurrentHashMap<>();
    private static final long TTL_MS = Duration.ofHours(6).toMillis();

    /**
     * Fetches real Google Maps rating & reviews for a cinema's address.
     * Returns null if Google Places API key is not configured or no match/reviews exist.
     */
    public Map<String, Object> getCinemaGoogleReviews(Cinema cinema) {
        if (cinema == null || apiKey == null || apiKey.isBlank()) {
            return null;
        }
        String address = cinema.getAddress() != null ? cinema.getAddress().trim() : "";
        if (address.isEmpty() && (cinema.getLatitude() == null || cinema.getLongitude() == null)) {
            return null;
        }

        CachedResult cached = cache.get(cinema.getId());
        long now = System.currentTimeMillis();
        if (cached != null && cached.expiresAt() > now) {
            return cached.data();
        }

        try {
            String query = ((cinema.getName() != null ? cinema.getName() + " " : "") + address).trim();
            StringBuilder findUrl = new StringBuilder("https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=")
                    .append(URLEncoder.encode(query, StandardCharsets.UTF_8))
                    .append("&inputtype=textquery&fields=place_id,name&language=vi&key=")
                    .append(URLEncoder.encode(apiKey, StandardCharsets.UTF_8));
            if (cinema.getLatitude() != null && cinema.getLongitude() != null) {
                findUrl.append("&locationbias=point:")
                        .append(cinema.getLatitude()).append(",").append(cinema.getLongitude());
            }

            JsonNode findRoot = getJson(findUrl.toString());
            if (findRoot == null || !"OK".equals(findRoot.path("status").asText())) {
                cache.put(cinema.getId(), new CachedResult(null, now + Duration.ofMinutes(30).toMillis()));
                return null;
            }
            JsonNode candidates = findRoot.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                cache.put(cinema.getId(), new CachedResult(null, now + Duration.ofMinutes(30).toMillis()));
                return null;
            }
            String placeId = candidates.get(0).path("place_id").asText("");
            if (placeId.isBlank()) {
                cache.put(cinema.getId(), new CachedResult(null, now + Duration.ofMinutes(30).toMillis()));
                return null;
            }

            String detailsUrl = "https://maps.googleapis.com/maps/api/place/details/json?place_id="
                    + URLEncoder.encode(placeId, StandardCharsets.UTF_8)
                    + "&fields=name,rating,user_ratings_total,reviews,url&language=vi&reviews_sort=most_relevant&key="
                    + URLEncoder.encode(apiKey, StandardCharsets.UTF_8);

            JsonNode detailRoot = getJson(detailsUrl);
            if (detailRoot == null || !"OK".equals(detailRoot.path("status").asText())) {
                cache.put(cinema.getId(), new CachedResult(null, now + Duration.ofMinutes(30).toMillis()));
                return null;
            }
            JsonNode result = detailRoot.path("result");
            boolean hasRating = result.has("rating") && !result.path("rating").isNull();
            JsonNode reviewsNode = result.path("reviews");
            List<Map<String, Object>> reviews = new ArrayList<>();
            if (reviewsNode.isArray()) {
                for (JsonNode rev : reviewsNode) {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("authorName", rev.path("author_name").asText(""));
                    item.put("profilePhotoUrl", rev.path("profile_photo_url").asText(""));
                    item.put("rating", rev.path("rating").asInt(0));
                    item.put("relativeTimeDescription", rev.path("relative_time_description").asText(""));
                    item.put("text", rev.path("text").asText(""));
                    reviews.add(item);
                }
            }

            if (!hasRating && reviews.isEmpty()) {
                cache.put(cinema.getId(), new CachedResult(null, now + TTL_MS));
                return null;
            }

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("placeId", placeId);
            out.put("placeName", result.path("name").asText(cinema.getName()));
            out.put("rating", hasRating ? result.path("rating").asDouble() : null);
            out.put("userRatingsTotal", result.path("user_ratings_total").asInt(0));
            out.put("googleMapsUrl", result.path("url").asText(""));
            out.put("reviews", reviews);

            cache.put(cinema.getId(), new CachedResult(out, now + TTL_MS));
            return out;
        } catch (Exception ex) {
            log.warn("Failed to fetch Google Maps reviews for cinema {}: {}", cinema.getId(), ex.getMessage());
            return null;
        }
    }

    private JsonNode getJson(String url) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(6))
                .GET()
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            return null;
        }
        return objectMapper.readTree(resp.body());
    }
}
