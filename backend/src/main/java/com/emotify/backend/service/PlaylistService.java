package com.emotify.backend.service;

import com.emotify.backend.model.Playlist;
import com.emotify.backend.model.PlaylistSong;
import com.emotify.backend.model.User;
import com.emotify.backend.repository.PlaylistRepository;
import com.emotify.backend.repository.PlaylistSongRepository;
import com.emotify.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PlaylistService {

    private final PlaylistRepository playlistRepository;
    private final PlaylistSongRepository playlistSongRepository;
    private final UserRepository userRepository;

    private User getUserByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private Playlist getOwnedPlaylist(Long playlistId, String email) {
        User user = getUserByEmail(email);
        Playlist playlist = playlistRepository.findById(playlistId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Playlist not found"));
        if (!Objects.equals(playlist.getUserId(), user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to playlist");
        }
        return playlist;
    }

    public Playlist createPlaylist(String name, String email) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Playlist name is required");
        }
        User user = getUserByEmail(email);
        Playlist playlist = new Playlist();
        playlist.setUserId(user.getId());
        playlist.setName(name.trim());
        return playlistRepository.save(playlist);
    }

    public List<Map<String, Object>> getUserPlaylists(String email) {
        User user = getUserByEmail(email);
        List<Playlist> playlists = playlistRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        List<Map<String, Object>> result = new ArrayList<>();
        for (Playlist p : playlists) {
            Map<String, Object> map = new HashMap<>();
            map.put("id", p.getId());
            map.put("name", p.getName());
            map.put("createdAt", p.getCreatedAt());
            List<PlaylistSong> songs = playlistSongRepository.findByPlaylistIdOrderByAddedAtAsc(p.getId());
            map.put("songCount", songs.size());
            map.put("coverArt", songs.isEmpty() ? null : songs.get(0).getAlbumArt());
            result.add(map);
        }
        return result;
    }

    public List<PlaylistSong> getPlaylistSongs(Long playlistId, String email) {
        getOwnedPlaylist(playlistId, email);
        return playlistSongRepository.findByPlaylistIdOrderByAddedAtAsc(playlistId);
    }

    public PlaylistSong addSong(Long playlistId, Map<String, Object> songData, String email) {
        getOwnedPlaylist(playlistId, email);
        PlaylistSong song = new PlaylistSong();
        song.setPlaylistId(playlistId);
        song.setTitle((String) songData.get("title"));
        song.setArtist((String) songData.get("artist"));
        song.setAlbum((String) songData.get("album"));
        song.setAlbumArt((String) songData.get("albumArt"));
        song.setSongUrl((String) songData.get("spotifyUrl"));
        song.setPreviewUrl((String) songData.get("previewUrl"));
        song.setSource((String) songData.get("source"));
        return playlistSongRepository.save(song);
    }

    @Transactional
    public void deletePlaylist(Long playlistId, String email) {
        getOwnedPlaylist(playlistId, email);
        playlistSongRepository.deleteByPlaylistId(playlistId);
        playlistRepository.deleteById(playlistId);
    }

    public void removeSong(Long songId, String email) {
        PlaylistSong song = playlistSongRepository.findById(songId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found"));
        getOwnedPlaylist(song.getPlaylistId(), email);
        playlistSongRepository.deleteById(songId);
    }
}