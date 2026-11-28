package com.emotify.backend.service;

import com.emotify.backend.model.Playlist;
import com.emotify.backend.model.PlaylistSong;
import com.emotify.backend.model.User;
import com.emotify.backend.repository.PlaylistRepository;
import com.emotify.backend.repository.PlaylistSongRepository;
import com.emotify.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PlaylistServiceTest {

    @Mock
    private PlaylistRepository playlistRepository;

    @Mock
    private PlaylistSongRepository playlistSongRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private PlaylistService playlistService;

    private User user(Long id, String email) {
        User u = new User();
        u.setId(id);
        u.setEmail(email);
        return u;
    }

    private Playlist playlist(Long id, Long userId) {
        Playlist p = new Playlist();
        p.setId(id);
        p.setUserId(userId);
        p.setName("Test");
        return p;
    }

    @Test
    void getPlaylistSongsRejectsNonOwner() {
        when(userRepository.findByEmail("other@example.com")).thenReturn(Optional.of(user(2L, "other@example.com")));
        when(playlistRepository.findById(10L)).thenReturn(Optional.of(playlist(10L, 1L)));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> playlistService.getPlaylistSongs(10L, "other@example.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void addSongRejectsNonOwner() {
        when(userRepository.findByEmail("other@example.com")).thenReturn(Optional.of(user(2L, "other@example.com")));
        when(playlistRepository.findById(10L)).thenReturn(Optional.of(playlist(10L, 1L)));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> playlistService.addSong(10L, Map.of("title", "Song"), "other@example.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void deletePlaylistRejectsNonOwner() {
        when(userRepository.findByEmail("other@example.com")).thenReturn(Optional.of(user(2L, "other@example.com")));
        when(playlistRepository.findById(10L)).thenReturn(Optional.of(playlist(10L, 1L)));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> playlistService.deletePlaylist(10L, "other@example.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void removeSongRejectsNonOwner() {
        PlaylistSong song = new PlaylistSong();
        song.setId(5L);
        song.setPlaylistId(10L);

        when(playlistSongRepository.findById(5L)).thenReturn(Optional.of(song));
        when(userRepository.findByEmail("other@example.com")).thenReturn(Optional.of(user(2L, "other@example.com")));
        when(playlistRepository.findById(10L)).thenReturn(Optional.of(playlist(10L, 1L)));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> playlistService.removeSong(5L, "other@example.com"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void getPlaylistSongsSucceedsForOwner() {
        when(userRepository.findByEmail("owner@example.com")).thenReturn(Optional.of(user(1L, "owner@example.com")));
        when(playlistRepository.findById(10L)).thenReturn(Optional.of(playlist(10L, 1L)));
        when(playlistSongRepository.findByPlaylistIdOrderByAddedAtAsc(10L)).thenReturn(List.of());

        List<PlaylistSong> songs = playlistService.getPlaylistSongs(10L, "owner@example.com");
        assertEquals(0, songs.size());
        verify(playlistSongRepository).findByPlaylistIdOrderByAddedAtAsc(10L);
    }
}
