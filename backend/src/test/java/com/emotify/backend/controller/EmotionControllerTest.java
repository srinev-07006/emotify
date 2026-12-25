package com.emotify.backend.controller;

import com.emotify.backend.service.EmotionService;
import com.emotify.backend.service.RecommendService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmotionControllerTest {

    @Mock
    private EmotionService emotionService;

    @Mock
    private RecommendService recommendService;

    @InjectMocks
    private EmotionController emotionController;

    @Test
    @SuppressWarnings("unchecked")
    void detectMultiUsesWeightedSoftScoresAndSavesSingleHistory() {
        Authentication auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("user@example.com");

        when(emotionService.predictEmotion("img1")).thenReturn(Map.of(
                "emotion", "happy",
                "confidence", 0.90,
                "all_scores", Map.of("happy", 0.90, "neutral", 0.10)
        ));
        when(emotionService.predictEmotion("img2")).thenReturn(Map.of(
                "emotion", "neutral",
                "confidence", 0.51,
                "all_scores", Map.of("happy", 0.49, "neutral", 0.51)
        ));
        when(recommendService.recommend("happy", "user@example.com", "match", "all")).thenReturn(List.of());
        when(recommendService.recommend("neutral", "user@example.com", "match", "all")).thenReturn(List.of());

        ResponseEntity<?> response = emotionController.detectMulti(
                Map.of("images", List.of("img1", "img2")), auth);

        assertEquals(200, response.getStatusCode().value());
        Map<String, Object> body = (Map<String, Object>) response.getBody();
        assertEquals("happy", body.get("dominant"));
        assertEquals(2, body.get("totalFrames"));

        List<Map<String, Object>> breakdown = (List<Map<String, Object>>) body.get("breakdown");
        assertEquals("happy", breakdown.get(0).get("emotion"));
        assertEquals(75, breakdown.get(0).get("percentage"));
        assertEquals("neutral", breakdown.get(1).get("emotion"));
        assertEquals(25, breakdown.get(1).get("percentage"));

        verify(emotionService, times(1)).saveHistory(eq("user@example.com"), eq("happy"), anyDouble());
    }
}
