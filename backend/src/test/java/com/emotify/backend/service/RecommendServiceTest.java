package com.emotify.backend.service;

import com.emotify.backend.model.Playlist;
import com.emotify.backend.model.PlaylistSong;
import com.emotify.backend.model.SongFeedback;
import com.emotify.backend.model.User;
import com.emotify.backend.repository.PlaylistRepository;
import com.emotify.backend.repository.PlaylistSongRepository;
import com.emotify.backend.repository.SongFeedbackRepository;
import com.emotify.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecommendServiceTest {

    @Mock
    private MusicService musicService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private SongFeedbackRepository feedbackRepository;

    @Mock
    private PlaylistRepository playlistRepository;

    @Mock
    private PlaylistSongRepository playlistSongRepository;

    @InjectMocks
    private RecommendService recommendService;

    @Test
    void filtersDislikedBoostsAffinityAndCapsArtists() {
        User user = new User();
        user.setId(1L);
        user.setEmail("u@example.com");

        SongFeedback dislike = new SongFeedback();
        dislike.setSongTitle("Bad Song");
        dislike.setSongArtist("Artist X");
        dislike.setEmotion("happy");
        dislike.setLiked(false);

        Playlist pl = new Playlist();
        pl.setId(10L);
        PlaylistSong saved = new PlaylistSong();
        saved.setArtist("Fav Artist");

        when(userRepository.findByEmail("u@example.com")).thenReturn(Optional.of(user));
        when(feedbackRepository.findByUserId(1L)).thenReturn(List.of(dislike));
        when(playlistRepository.findByUserIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(pl));
        when(playlistSongRepository.findByPlaylistIdIn(List.of(10L))).thenReturn(List.of(saved));

        when(musicService.searchTracks(eq("happy"), anyInt(), eq("match"), eq("all"))).thenReturn(List.of(
                Map.of("title", "Bad Song", "artist", "Artist X", "previewUrl", "https://p/bad.mp3"),
                Map.of("title", "Other 1", "artist", "Other", "previewUrl", "https://p/1.mp3"),
                Map.of("title", "Fav 1", "artist", "Fav Artist", "previewUrl", "https://p/f1.mp3"),
                Map.of("title", "Fav 2", "artist", "Fav Artist", "previewUrl", "https://p/f2.mp3"),
                Map.of("title", "Fav 3", "artist", "Fav Artist", "previewUrl", "https://p/f3.mp3")
        ));

        List<Map<String, Object>> tracks = recommendService.recommend("happy", "u@example.com", "match", "all");

        // Bad Song filtered out; Fav Artist prioritized first (2 tracks), then Other 1, then overflow Fav 3
        assertEquals(4, tracks.size());
        assertEquals("Fav Artist", tracks.get(0).get("artist"));
        assertEquals("Fav Artist", tracks.get(1).get("artist"));
        assertEquals("Other", tracks.get(2).get("artist"));
        assertEquals("Fav 3", tracks.get(3).get("title"));
    }
}
