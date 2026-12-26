import { Capacitor } from "@capacitor/core";
import { supabase, isSupabaseConfigured } from "../supabaseClient";

export const ANDROID_AUTH_REDIRECT_URL = "com.emotify.app://auth-callback";

export function getAuthRedirectUrl() {
  if (Capacitor.isNativePlatform()) {
    return ANDROID_AUTH_REDIRECT_URL;
  }
  return typeof window !== "undefined" ? window.location.origin : undefined;
}

export async function handleAuthCallbackUrl(rawUrl) {
  if (!rawUrl || !supabase) return false;
  try {
    const parsed = new URL(rawUrl);
    const code = parsed.searchParams.get("code");
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data?.session) return true;
    }

    const hashStr = parsed.hash?.startsWith("#") ? parsed.hash.slice(1) : "";
    if (hashStr) {
      const hashParams = new URLSearchParams(hashStr);
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!error && data?.session) return true;
      }
    }
  } catch {}
  return false;
}

function requireSupabase() {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      "Supabase is not configured. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY."
    );
  }
  return supabase;
}

async function requireUser() {
  const sb = requireSupabase();
  const { data, error } = await sb.auth.getUser();
  if (error || !data?.user) {
    throw new Error("Please log in again.");
  }
  return data.user;
}

export async function signUp(name, email, password) {
  const sb = requireSupabase();
  if (!name?.trim() || !email?.trim() || !password) {
    throw new Error("Name, email, and password are required.");
  }
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { name: name.trim() },
      emailRedirectTo: getAuthRedirectUrl(),
    },
  });
  if (error) throw error;
  return data;
}

export async function signIn(email, password) {
  const sb = requireSupabase();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session || null;
}

export async function saveEmotionScan(emotion, confidence) {
  const sb = requireSupabase();
  const user = await requireUser();
  const { error } = await sb.from("emotify_history").insert({
    user_id: user.id,
    emotion,
    confidence,
  });
  if (error) throw error;
}

export async function getHistory() {
  const sb = requireSupabase();
  const user = await requireUser();
  const { data, error } = await sb
    .from("emotify_history")
    .select("id, emotion, confidence, detected_at")
    .eq("user_id", user.id)
    .order("detected_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    emotion: row.emotion,
    confidence: row.confidence,
    detectedAt: row.detected_at,
  }));
}

export async function getPlaylists() {
  const sb = requireSupabase();
  const user = await requireUser();
  const { data, error } = await sb
    .from("emotify_playlists")
    .select("id, name, created_at, emotify_playlist_songs(id, album_art)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (data || []).map((pl) => {
    const songs = pl.emotify_playlist_songs || [];
    return {
      id: pl.id,
      name: pl.name,
      createdAt: pl.created_at,
      songCount: songs.length,
      coverArt: songs.length > 0 ? songs[0].album_art : null,
    };
  });
}

export async function getPlaylistsWithSongs() {
  const sb = requireSupabase();
  const user = await requireUser();
  const { data, error } = await sb
    .from("emotify_playlists")
    .select("id, name, emotify_playlist_songs(artist)")
    .eq("user_id", user.id);
  if (error) throw error;
  return (data || []).map((pl) => ({
    id: pl.id,
    name: pl.name,
    songs: pl.emotify_playlist_songs || [],
  }));
}

export async function createPlaylist(name) {
  const sb = requireSupabase();
  const user = await requireUser();
  if (!name?.trim()) throw new Error("Playlist name is required.");
  const { data, error } = await sb
    .from("emotify_playlists")
    .insert({ user_id: user.id, name: name.trim() })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deletePlaylist(id) {
  const sb = requireSupabase();
  await requireUser();
  const { error } = await sb.from("emotify_playlists").delete().eq("id", id);
  if (error) throw error;
}

export async function getPlaylistSongs(playlistId) {
  const sb = requireSupabase();
  await requireUser();
  const { data, error } = await sb
    .from("emotify_playlist_songs")
    .select("*")
    .eq("playlist_id", playlistId)
    .order("added_at", { ascending: true });
  if (error) throw error;
  return (data || []).map((s) => ({
    id: s.id,
    playlistId: s.playlist_id,
    title: s.title,
    artist: s.artist,
    album: s.album,
    albumArt: s.album_art,
    songUrl: s.song_url,
    previewUrl: s.preview_url,
    source: s.source,
    addedAt: s.added_at,
  }));
}

export async function addSongToPlaylist(playlistId, song) {
  const sb = requireSupabase();
  await requireUser();
  const { data, error } = await sb
    .from("emotify_playlist_songs")
    .insert({
      playlist_id: playlistId,
      title: song.title,
      artist: song.artist || "",
      album: song.album || null,
      album_art: song.albumArt || null,
      song_url: song.spotifyUrl || song.songUrl || null,
      preview_url: song.previewUrl || null,
      source: song.source || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function removeSongFromPlaylist(songId) {
  const sb = requireSupabase();
  await requireUser();
  const { error } = await sb.from("emotify_playlist_songs").delete().eq("id", songId);
  if (error) throw error;
}

export async function saveFeedback({ songTitle, songArtist, emotion, liked }) {
  const sb = requireSupabase();
  const user = await requireUser();
  const { error } = await sb.from("emotify_song_feedback").upsert(
    {
      user_id: user.id,
      song_title: songTitle,
      song_artist: songArtist || "",
      emotion: emotion || "unknown",
      liked,
    },
    { onConflict: "user_id,song_title,song_artist,emotion" }
  );
  if (error) throw error;
}

export async function getFeedback() {
  const sb = requireSupabase();
  const user = await requireUser();
  const { data, error } = await sb
    .from("emotify_song_feedback")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((f) => ({
    id: f.id,
    songTitle: f.song_title,
    songArtist: f.song_artist,
    emotion: f.emotion,
    liked: f.liked,
    createdAt: f.created_at,
  }));
}

export async function getProfileAndAnalytics() {
  const user = await requireUser();
  const [history, feedback] = await Promise.all([getHistory(), getFeedback()]);

  const emotionCounts = {};
  for (const h of history) {
    emotionCounts[h.emotion] = (emotionCounts[h.emotion] || 0) + 1;
  }

  let dominantEmotion = "none";
  let maxCount = 0;
  for (const [emo, count] of Object.entries(emotionCounts)) {
    if (count > maxCount) {
      maxCount = count;
      dominantEmotion = emo;
    }
  }

  const total = history.length;
  const breakdown = Object.entries(emotionCounts)
    .map(([emotion, count]) => ({
      emotion,
      count,
      percentage: total > 0 ? Math.round((count * 100) / total) : 0,
    }))
    .sort((a, b) => b.percentage - a.percentage);

  return {
    profile: {
      name:
        (user.user_metadata && user.user_metadata.name) ||
        user.email?.split("@")[0] ||
        "User",
      email: user.email,
      totalScans: total,
      dominantEmotion,
      emotionCounts,
      joinedAt: user.created_at,
    },
    analytics: {
      breakdown,
      totalScans: total,
      recentHistory: history.slice(0, 7),
    },
    feedback,
  };
}
