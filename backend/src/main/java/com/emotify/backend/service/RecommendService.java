package com.emotify.backend.service;

import com.emotify.backend.model.Playlist;
import com.emotify.backend.model.PlaylistSong;
import com.emotify.backend.model.SongFeedback;
import com.emotify.backend.repository.PlaylistRepository;
import com.emotify.backend.repository.PlaylistSongRepository;
import com.emotify.backend.repository.SongFeedbackRepository;
import com.emotify.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
@RequiredArgsConstructor
public class RecommendService {

    private static final int TARGET_COUNT = 20;
    private static final int CANDIDATE_POOL_SIZE = 45;
    private static final int MAX_PER_ARTIST = 2;

    private final MusicService musicService;
    private final UserRepository userRepository;
    private final SongFeedbackRepository feedbackRepository;
    private final PlaylistRepository playlistRepository;
    private final PlaylistSongRepository playlistSongRepository;

    public List<Map<String, Object>> recommend(String emotion) {
        return recommend(emotion, null, "match", "all");
    }

    public List<Map<String, Object>> recommend(String emotion, String email, String mode, String genre) {
        List<Map<String, Object>> candidates = musicService.searchTracks(emotion, CANDIDATE_POOL_SIZE, mode, genre);
        if (candidates.isEmpty()) {
            return candidates;
        }

        Set<String> dislikedSongs = new HashSet<>();
        Set<String> likedSongs = new HashSet<>();
        Map<String, Double> artistAffinity = new HashMap<>();

        if (email != null && !email.isBlank()) {
            userRepository.findByEmail(email).ifPresent(user -> {
                loadFeedbackSignals(user.getId(), emotion, dislikedSongs, likedSongs, artistAffinity);
                loadPlaylistSignals(user.getId(), artistAffinity);
            });
        }

        // Filter out explicitly disliked songs and score remaining candidates
        List<ScoredTrack> scored = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            Map<String, Object> track = candidates.get(i);
            String songKey = songKey(track.get("title"), track.get("artist"));
            if (dislikedSongs.contains(songKey)) {
                continue;
            }

            double score = 0.0;
            // Prioritize tracks that have a playable 30s audio preview
            if (track.get("previewUrl") instanceof String p && !p.isBlank()) {
                score += 10.0;
            }
            if (likedSongs.contains(songKey)) {
                score += 3.0;
            }
            String artistKey = normalize(track.get("artist"));
            if (!artistKey.isEmpty()) {
                score += Math.min(6.0, Math.max(-4.0, artistAffinity.getOrDefault(artistKey, 0.0)));
            }
            // Small tie-breaker preserving variety
            score -= i * 0.01;
            scored.add(new ScoredTrack(track, score));
        }

        // If every single candidate was filtered out, keep original list as fallback
        if (scored.isEmpty()) {
            for (int i = 0; i < candidates.size(); i++) {
                scored.add(new ScoredTrack(candidates.get(i), -i * 0.01));
            }
        }

        scored.sort((a, b) -> Double.compare(b.score(), a.score()));

        // Enforce artist diversity cap (max 2 songs per artist in top 20)
        List<Map<String, Object>> result = new ArrayList<>();
        Map<String, Integer> artistCounts = new HashMap<>();
        List<Map<String, Object>> overflow = new ArrayList<>();

        for (ScoredTrack st : scored) {
            if (result.size() >= TARGET_COUNT) {
                break;
            }
            String artistKey = normalize(st.track().get("artist"));
            int count = artistCounts.getOrDefault(artistKey, 0);
            if (!artistKey.isEmpty() && count >= MAX_PER_ARTIST) {
                overflow.add(st.track());
                continue;
            }
            artistCounts.put(artistKey, count + 1);
            result.add(st.track());
        }

        for (Map<String, Object> extra : overflow) {
            if (result.size() >= TARGET_COUNT) {
                break;
            }
            result.add(extra);
        }

        return result;
    }

    private void loadFeedbackSignals(Long userId, String emotion,
                                     Set<String> dislikedSongs,
                                     Set<String> likedSongs,
                                     Map<String, Double> artistAffinity) {
        String targetEmotion = normalize(emotion);
        for (SongFeedback fb : feedbackRepository.findByUserId(userId)) {
            String key = songKey(fb.getSongTitle(), fb.getSongArtist());
            String artistKey = normalize(fb.getSongArtist());
            boolean sameEmotion = targetEmotion.equals(normalize(fb.getEmotion()));

            if (Boolean.FALSE.equals(fb.getLiked())) {
                dislikedSongs.add(key);
                if (!artistKey.isEmpty()) {
                    artistAffinity.merge(artistKey, sameEmotion ? -2.0 : -1.0, Double::sum);
                }
            } else if (Boolean.TRUE.equals(fb.getLiked())) {
                likedSongs.add(key);
                if (!artistKey.isEmpty()) {
                    artistAffinity.merge(artistKey, sameEmotion ? 2.5 : 1.0, Double::sum);
                }
            }
        }
    }

    private void loadPlaylistSignals(Long userId, Map<String, Double> artistAffinity) {
        List<Playlist> playlists = playlistRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (playlists.isEmpty()) {
            return;
        }
        List<Long> ids = playlists.stream().map(Playlist::getId).toList();
        for (PlaylistSong song : playlistSongRepository.findByPlaylistIdIn(ids)) {
            String artistKey = normalize(song.getArtist());
            if (!artistKey.isEmpty()) {
                artistAffinity.merge(artistKey, 1.5, Double::sum);
            }
        }
    }

    private static String songKey(Object title, Object artist) {
        return normalize(title) + "|" + normalize(artist);
    }

    private static String normalize(Object val) {
        return val instanceof String s ? s.trim().toLowerCase() : "";
    }

    private record ScoredTrack(Map<String, Object> track, double score) {}
}
