package com.emotify.backend.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MusicServiceTest {

    @Mock
    private RestTemplate restTemplate;

    private MusicService musicService;

    @BeforeEach
    void setUp() {
        musicService = new MusicService(restTemplate);
    }

    @Test
    void returnsDeezerTracksWithPreviewAndArtwork() {
        Map<String, Object> deezerItem = Map.of(
                "title", "Good Day",
                "link", "https://www.deezer.com/track/123",
                "preview", "https://cdns-preview.dzcdn.net/stream/123.mp3",
                "artist", Map.of("name", "Sunny Band"),
                "album", Map.of(
                        "title", "Bright Skies",
                        "cover_medium", "https://e-cdns-images.dzcdn.net/images/cover/abc/250x250.jpg"
                )
        );

        when(restTemplate.getForObject(contains("api.deezer.com/search"), eq(Map.class)))
                .thenReturn(Map.of("data", List.of(deezerItem)));

        List<Map<String, Object>> tracks = musicService.searchTracks("happy", 20);
        assertEquals(1, tracks.size());
        assertEquals("Good Day", tracks.get(0).get("title"));
        assertEquals("Sunny Band", tracks.get(0).get("artist"));
        assertEquals("Bright Skies", tracks.get(0).get("album"));
        assertEquals("https://e-cdns-images.dzcdn.net/images/cover/abc/250x250.jpg", tracks.get(0).get("albumArt"));
        assertEquals("https://www.deezer.com/track/123", tracks.get(0).get("spotifyUrl"));
        assertEquals("https://cdns-preview.dzcdn.net/stream/123.mp3", tracks.get(0).get("previewUrl"));
        assertEquals("deezer", tracks.get(0).get("source"));
    }

    @Test
    void fallsBackToItunesWhenDeezerErrors() {
        when(restTemplate.getForObject(contains("api.deezer.com/search"), eq(Map.class)))
                .thenThrow(new RestClientException("Deezer unavailable"));

        when(restTemplate.getForObject(contains("itunes.apple.com/search"), eq(Map.class)))
                .thenReturn(Map.of("results", List.of(
                        Map.of(
                                "trackName", "Fallback Song",
                                "artistName", "Artist B",
                                "collectionName", "Album B",
                                "artworkUrl100", "https://example.com/art.jpg",
                                "trackViewUrl", "https://music.apple.com/2",
                                "previewUrl", "https://example.com/prev.m4a"
                        )
                )));

        List<Map<String, Object>> tracks = musicService.searchTracks("sad", 20);
        assertEquals(1, tracks.size());
        assertEquals("Fallback Song", tracks.get(0).get("title"));
        assertEquals("itunes", tracks.get(0).get("source"));
    }

    @Test
    void fallsBackToItunesWhenDeezerReturnsEmpty() {
        when(restTemplate.getForObject(contains("api.deezer.com/search"), eq(Map.class)))
                .thenReturn(Map.of("data", List.of()));

        when(restTemplate.getForObject(contains("itunes.apple.com/search"), eq(Map.class)))
                .thenReturn(Map.of("results", List.of(Map.of("trackName", "Backup Track"))));

        List<Map<String, Object>> tracks = musicService.searchTracks("neutral", 20);
        assertEquals(1, tracks.size());
        assertEquals("Backup Track", tracks.get(0).get("title"));
        assertEquals("itunes", tracks.get(0).get("source"));
    }
}
