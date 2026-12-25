package com.emotify.backend.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.*;

@Service
@RequiredArgsConstructor
public class MusicService {

    private static final Logger log = LoggerFactory.getLogger(MusicService.class);
    private static final String DEEZER_SEARCH_URL = "https://api.deezer.com/search";
    private static final String ITUNES_SEARCH_URL = "https://itunes.apple.com/search";

    private final RestTemplate restTemplate;

    private static final Map<String, String> EMOTION_QUERIES = Map.of(
            "happy",    "feel good upbeat pop",
            "sad",      "sad emotional heartbreak ballad",
            "angry",    "heavy metal rock intense",
            "neutral",  "lofi chill instrumental",
            "fear",     "dark cinematic ambient",
            "surprise", "energetic upbeat dance",
            "disgust",  "alternative indie grunge"
    );

    public List<Map<String, Object>> searchTracks(String emotion, int limit) {
        try {
            List<Map<String, Object>> deezerTracks = searchDeezerTracks(emotion, limit);
            if (!deezerTracks.isEmpty()) {
                return deezerTracks;
            }
            log.warn("Deezer returned 0 tracks for emotion '{}', falling back to iTunes", emotion);
        } catch (Exception e) {
            log.warn("Deezer search failed for emotion '{}', falling back to iTunes: {}", emotion, e.getMessage());
        }
        return searchItunesTracks(emotion, limit);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> searchDeezerTracks(String emotion, int limit) {
        String query = EMOTION_QUERIES.getOrDefault(emotion == null ? "" : emotion.toLowerCase(), "pop");
        String url = UriComponentsBuilder.fromUriString(DEEZER_SEARCH_URL)
                .queryParam("q", query)
                .queryParam("limit", limit)
                .toUriString();

        Map<String, Object> response = restTemplate.getForObject(url, Map.class);
        if (response == null || !(response.get("data") instanceof List<?> items)) {
            return new ArrayList<>();
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Object rawItem : items) {
            if (rawItem instanceof Map<?, ?> item) {
                result.add(mapDeezerTrack((Map<String, Object>) item));
            }
        }
        return result;
    }

    private Map<String, Object> mapDeezerTrack(Map<String, Object> item) {
        Map<String, Object> track = new HashMap<>();
        track.put("title", item.get("title"));

        String artist = "";
        if (item.get("artist") instanceof Map<?, ?> artistMap
                && artistMap.get("name") instanceof String name) {
            artist = name;
        }
        track.put("artist", artist);

        String albumName = null;
        String albumArt = null;
        if (item.get("album") instanceof Map<?, ?> albumMap) {
            if (albumMap.get("title") instanceof String title) {
                albumName = title;
            }
            for (String key : List.of("cover_medium", "cover_big", "cover")) {
                if (albumMap.get(key) instanceof String cover && !cover.isBlank()) {
                    albumArt = cover;
                    break;
                }
            }
        }
        track.put("album", albumName);
        track.put("albumArt", albumArt);
        track.put("spotifyUrl", item.get("link"));
        track.put("previewUrl", item.get("preview"));
        track.put("source", "deezer");
        return track;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> searchItunesTracks(String emotion, int limit) {
        try {
            String query = EMOTION_QUERIES.getOrDefault(emotion == null ? "" : emotion.toLowerCase(), "pop");
            String url = UriComponentsBuilder.fromUriString(ITUNES_SEARCH_URL)
                    .queryParam("term", query)
                    .queryParam("media", "music")
                    .queryParam("limit", limit)
                    .queryParam("entity", "song")
                    .toUriString();

            Map<String, Object> response = restTemplate.getForObject(url, Map.class);
            if (response == null || !(response.get("results") instanceof List<?> items)) {
                return new ArrayList<>();
            }

            List<Map<String, Object>> result = new ArrayList<>();
            for (Object rawItem : items) {
                if (!(rawItem instanceof Map<?, ?> item)) {
                    continue;
                }
                Map<String, Object> track = new HashMap<>();
                track.put("title", item.get("trackName"));
                track.put("artist", item.get("artistName"));
                track.put("album", item.get("collectionName"));
                track.put("albumArt", item.get("artworkUrl100"));
                track.put("spotifyUrl", item.get("trackViewUrl"));
                track.put("previewUrl", item.get("previewUrl"));
                track.put("source", "itunes");
                result.add(track);
            }
            return result;
        } catch (Exception e) {
            log.warn("iTunes search error: {}", e.getMessage());
            return new ArrayList<>();
        }
    }
}
