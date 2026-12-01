package com.cinema.booking.service.ai;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

public final class VietnameseTextNormalizer {

    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern PUNCTUATION = Pattern.compile("[!?.,;:\"'()\\[\\]{}]+");
    private static final Pattern MULTI_SPACE = Pattern.compile("\\s+");

    private VietnameseTextNormalizer() {
    }

    public static String normalize(String input) {
        if (input == null) {
            return "";
        }
        String replaced = input.replace('đ', 'd').replace('Đ', 'D');
        String decomposed = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        String stripped = COMBINING_MARKS.matcher(decomposed).replaceAll("");
        String noPunctuation = PUNCTUATION.matcher(stripped).replaceAll(" ");
        return MULTI_SPACE.matcher(noPunctuation.toLowerCase(Locale.ROOT).trim()).replaceAll(" ");
    }

    public static boolean containsAny(String normalizedText, String... candidates) {
        if (normalizedText == null || normalizedText.isEmpty() || candidates == null) {
            return false;
        }
        for (String candidate : candidates) {
            if (candidate != null && !candidate.isEmpty() && normalizedText.contains(candidate)) {
                return true;
            }
        }
        return false;
    }
}
