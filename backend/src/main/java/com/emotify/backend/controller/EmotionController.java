package com.emotify.backend.controller;

import com.emotify.backend.service.EmotionService;
import com.emotify.backend.service.RecommendService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/emotion")
@RequiredArgsConstructor
public class EmotionController {

    private final EmotionService emotionService;
    private final RecommendService recommendService;

    @PostMapping("/detect")
    public ResponseEntity<?> detect(@RequestBody Map<String, String> body,
                                    Authentication auth) {
        try {
            String image = body.get("image");
            if (image == null || image.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "image field is required"));
            }

            String mode = body.getOrDefault("mode", "match");
            String genre = body.getOrDefault("genre", "all");
            String email = auth.getName();
            Map<String, Object> result = new HashMap<>(emotionService.detectEmotion(image, email));
            String emotion = (String) result.get("emotion");
            result.put("songs", recommendService.recommend(emotion, email, mode, genre));
            result.put("mode", mode);
            result.put("genre", genre);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/detect-multi")
    public ResponseEntity<?> detectMulti(@RequestBody Map<String, Object> body,
                                         Authentication auth) {
        try {
            String email = auth.getName();
            Object rawImages = body.get("images");
            if (!(rawImages instanceof List<?> rawList) || rawList.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "images field is required"));
            }
            List<String> images = rawList.stream()
                    .filter(String.class::isInstance)
                    .map(String.class::cast)
                    .toList();
            if (images.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "images field is required"));
            }

            // Predict emotion scores for each frame without writing duplicate history rows
            Map<String, Double> weightedScores = new HashMap<>();
            double totalWeight = 0.0;
            int validFrames = 0;

            for (String image : images) {
                try {
                    Map<String, Object> result = emotionService.predictEmotion(image);
                    double frameConf = result.get("confidence") instanceof Number n ? n.doubleValue() : 1.0;
                    double weight = Math.max(frameConf, 0.1);

                    Object rawScores = result.get("all_scores");
                    if (rawScores instanceof Map<?, ?> scoreMap && !scoreMap.isEmpty()) {
                        for (Map.Entry<?, ?> entry : scoreMap.entrySet()) {
                            if (entry.getKey() instanceof String emo && entry.getValue() instanceof Number val) {
                                weightedScores.merge(emo, val.doubleValue() * weight, Double::sum);
                            }
                        }
                        totalWeight += weight;
                        validFrames++;
                    } else if (result.get("emotion") instanceof String emo) {
                        weightedScores.merge(emo, weight, Double::sum);
                        totalWeight += weight;
                        validFrames++;
                    }
                } catch (Exception e) {
                    // skip failed frames
                }
            }

            if (validFrames == 0 || weightedScores.isEmpty() || totalWeight <= 0) {
                return ResponseEntity.badRequest().body(Map.of("error", "No emotions detected"));
            }

            // Normalize averaged scores across frames
            Map<String, Double> avgScores = new HashMap<>();
            double scoreSum = 0.0;
            for (Map.Entry<String, Double> entry : weightedScores.entrySet()) {
                double avg = entry.getValue() / totalWeight;
                avgScores.put(entry.getKey(), avg);
                scoreSum += avg;
            }

            // Sort by probability descending and keep meaningful emotions (>= 5%, or top 1)
            List<Map.Entry<String, Double>> sorted = avgScores.entrySet().stream()
                    .sorted((a, b) -> Double.compare(b.getValue(), a.getValue()))
                    .toList();

            double norm = scoreSum > 0 ? scoreSum : 1.0;
            String dominantEmotion = sorted.get(0).getKey();
            double dominantConfidence = sorted.get(0).getValue() / norm;

            emotionService.saveHistory(email, dominantEmotion, Math.round(dominantConfidence * 10000.0) / 10000.0);

            String mode = body.get("mode") instanceof String m ? m : "match";
            String genre = body.get("genre") instanceof String g ? g : "all";

            List<Map<String, Object>> breakdown = new ArrayList<>();
            for (Map.Entry<String, Double> entry : sorted) {
                int pct = (int) Math.round((entry.getValue() / norm) * 100.0);
                if (pct < 5 && !breakdown.isEmpty()) {
                    continue;
                }
                Map<String, Object> item = new HashMap<>();
                item.put("emotion", entry.getKey());
                item.put("percentage", Math.max(pct, 1));
                item.put("songs", recommendService.recommend(entry.getKey(), email, mode, genre));
                breakdown.add(item);
            }

            return ResponseEntity.ok(Map.of(
                    "breakdown", breakdown,
                    "dominant", dominantEmotion,
                    "totalFrames", validFrames,
                    "mode", mode,
                    "genre", genre
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}