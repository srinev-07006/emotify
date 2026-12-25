package com.emotify.backend.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

@Service
@RequiredArgsConstructor
public class MusicService {

    private static final Logger log = LoggerFactory.getLogger(MusicService.class);
    private static final String DEEZER_PLAYLIST_SEARCH_URL = "https://api.deezer.com/search/playlist";
    private static final String DEEZER_PLAYLIST_TRACKS_URL = "https://api.deezer.com/playlist/{id}/tracks";
    private static final String DEEZER_SEARCH_URL = "https://api.deezer.com/search";
    private static final String ITUNES_SEARCH_URL = "https://itunes.apple.com/search";

    private final RestTemplate restTemplate;

    private static final Map<String, List<String>> MATCH_QUERIES = Map.of(
            "happy",    List.of("happy feel good", "upbeat pop hits", "good vibes summer"),
            "sad",      List.of("sad songs ballads", "melancholy acoustic", "heartbreak chill"),
            "angry",    List.of("heavy rock metal", "intense workout rock", "hard rock rage"),
            "neutral",  List.of("lofi chill beats", "ambient study instrumental", "chillhop relax"),
            "fear",     List.of("dark ambient cinematic", "moody atmospheric", "thriller soundtrack"),
            "surprise", List.of("energetic dance hits", "electronic party upbeat", "high energy pop"),
            "disgust",  List.of("alternative grunge indie", "90s alternative rock", "edgy indie rock")
    );

    private static final Map<String, List<String>> UPLIFT_QUERIES = Map.of(
            "happy",    List.of("happy feel good", "upbeat dance pop", "party mood booster"),
            "sad",      List.of("uplifting acoustic feel good", "comfort warm indie", "hopeful positive pop"),
            "angry",    List.of("calm lofi chill", "peaceful acoustic guitar", "relaxing ambient chill"),
            "neutral",  List.of("feel good chill pop", "upbeat indie groove", "fresh morning vibes"),
            "fear",     List.of("calming piano ambient", "peaceful instrumental relax", "warm acoustic calm"),
            "surprise", List.of("feel good pop groove", "energetic indie dance", "upbeat vibes"),
            "disgust",  List.of("fresh upbeat indie pop", "clean acoustic chill", "feel good classics")
    );

    private static final Map<String, String> GENRE_TERMS = Map.of(
            "pop",        "pop",
            "rock",       "rock",
            "lofi",       "lofi",
            "indie",      "indie",
            "hiphop",     "hip hop",
            "electronic", "electronic"
    );

    public List<Map<String, Object>> searchTracks(String emotion, int limit) {
        return searchTracks(emotion, limit, "match", "all");
    }

    public List<Map<String, Object>> searchTracks(String emotion, int limit, String mode, String genre) {
        String query = buildQuery(emotion, mode, genre);
        try {
            List<Map<String, Object>> deezerTracks = searchDeezerCurated(query, limit);
            if (!deezerTracks.isEmpty()) {
                return deezerTracks;
            }
            log.warn("Deezer returned 0 tracks for query '{}', falling back to iTunes", query);
        } catch (Exception e) {
            log.warn("Deezer search failed for query '{}', falling back to iTunes: {}", query, e.getMessage());
        }
        return searchItunesTracks(query, limit);
    }

    String buildQuery(String emotion, String mode, String genre) {
        String normalizedEmotion = emotion == null ? "" : emotion.trim().toLowerCase();
        boolean uplift = "uplift".equalsIgnoreCase(mode);
        Map<String, List<String>> pool = uplift ? UPLIFT_QUERIES : MATCH_QUERIES;
        List<String> variants = pool.getOrDefault(normalizedEmotion, List.of("popular music"));
        String base = variants.get(ThreadLocalRandom.current().nextInt(variants.size()));

        if (genre != null) {
            String genreTerm = GENRE_TERMS.get(genre.trim().toLowerCase());
            if (genreTerm != null && !base.toLowerCase().contains(genreTerm)) {
                return base + " " + genreTerm;
            }
        }
        return base;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> searchDeezerCurated(String query, int limit) {
        List<Map<String, Object>> collected = new ArrayList<>();
        Set<String> seenKeys = new HashSet<>();

        // 1. Fetch tracks from top matching Deezer mood playlists for genuine mood curation & variety
        try {
            String playlistSearchUrl = UriComponentsBuilder.fromUriString(DEEZER_PLAYLIST_SEARCH_URL)
                    .queryParam("q", query)
                    .queryParam("limit", 5)
                    .toUriString();
            Map<String, Object> playlistResp = restTemplate.getForObject(playlistSearchUrl, Map.class);
            if (playlistResp != null && playlistResp.get("data") instanceof List<?> playlists) {
                List<Object> shuffledPlaylists = new ArrayList<>(playlists);
                Collections.shuffle(shuffledPlaylists);

                int playlistsFetched = 0;
                for (Object rawPl : shuffledPlaylists) {
                    if (playlistsFetched >= 2 || collected.size() >= limit) {
                        break;
                    }
                    if (!(rawPl instanceof Map<?, ?> pl) || pl.get("id") == null) {
                        continue;
                    }
                    if (pl.get("nb_tracks") instanceof Number nb && nb.intValue() < 8) {
                        continue;
                    }

                    String tracksUrl = UriComponentsBuilder.fromUriString(DEEZER_PLAYLIST_TRACKS_URL)
                            .queryParam("limit", Math.max(25, limit))
                            .buildAndExpand(pl.get("id"))
                            .toUriString();
                    Map<String, Object> tracksResp = restTemplate.getForObject(tracksUrl, Map.class);
                    if (tracksResp != null && tracksResp.get("data") instanceof List<?> items) {
                        playlistsFetched++;
                        for (Object rawItem : items) {
                            if (rawItem instanceof Map<?, ?> item) {
                                addUniqueTrack(collected, seenKeys, mapDeezerTrack((Map<String, Object>) item));
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Deezer playlist lookup skipped for '{}': {}", query, e.getMessage());
        }

        // 2. Top up via Deezer track search if playlists returned fewer than requested
        if (collected.size() < limit) {
            String searchUrl = UriComponentsBuilder.fromUriString(DEEZER_SEARCH_URL)
                    .queryParam("q", query)
                    .queryParam("limit", limit)
                    .toUriString();
            Map<String, Object> searchResp = restTemplate.getForObject(searchUrl, Map.class);
            if (searchResp != null && searchResp.get("data") instanceof List<?> items) {
                for (Object rawItem : items) {
                    if (rawItem instanceof Map<?, ?> item) {
                        addUniqueTrack(collected, seenKeys, mapDeezerTrack((Map<String, Object>) item));
                    }
                }
            }
        }

        Collections.shuffle(collected);
        return collected.size() > limit ? new ArrayList<>(collected.subList(0, limit)) : collected;
    }

    private void addUniqueTrack(List<Map<String, Object>> target, Set<String> seenKeys, Map<String, Object> track) {
        Object title = track.get("title");
        Object artist = track.get("artist");
        if (title == null) {
            return;
        }
        String key = (title + "|" + (artist == null ? "" : artist)).toLowerCase();
        if (seenKeys.add(key)) {
            target.add(track);
        }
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
        if (item.get("rank") instanceof Number rank) {
            track.put("rank", rank.longValue());
        }
        return track;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> searchItunesTracks(String query, int limit) {
        try {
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
