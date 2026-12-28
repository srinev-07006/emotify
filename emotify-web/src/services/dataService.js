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
    const queryType = parsed.searchParams.get("type");
    const code = parsed.searchParams.get("code");
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data?.session) {
        return queryType === "recovery" ? "recovery" : true;
      }
    }

    const hashStr = parsed.hash?.startsWith("#") ? parsed.hash.slice(1) : "";
    if (hashStr) {
      const hashParams = new URLSearchParams(hashStr);
      const hashType = hashParams.get("type");
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!error && data?.session) {
          return (hashType || queryType) === "recovery" ? "recovery" : true;
        }
      }
    }
  } catch {}
  return false;
}

const CACHE_PREFIX = "emotify_cache_";
const LAST_RESULT_KEY = "emotify_last_result";
const PREF_KEYS = {
  mode: "emotify_mode",
  genre: "emotify_genre",
  language: "emotify_language",
};
const VALID_MODES = new Set(["match", "uplift"]);
const VALID_GENRES = new Set([
  "all",
  "pop",
  "rock",
  "lofi",
  "indie",
  "hiphop",
  "electronic",
]);
const VALID_LANGUAGES = new Set([
  "all",
  "english",
  "hindi",
  "punjabi",
  "tamil",
  "telugu",
  "spanish",
  "korean",
  "japanese",
]);

function safeStorageGet(key) {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    if (typeof localStorage === "undefined") return;
    if (value === undefined || value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {}
}

function normalizePreferences(prefs = {}) {
  const mode = VALID_MODES.has(prefs.mode) ? prefs.mode : "match";
  const genre = VALID_GENRES.has(prefs.genre) ? prefs.genre : "all";
  const language = VALID_LANGUAGES.has(prefs.language) ? prefs.language : "all";
  return { mode, genre, language };
}

export function getPreferences() {
  return normalizePreferences({
    mode: safeStorageGet(PREF_KEYS.mode) || "match",
    genre: safeStorageGet(PREF_KEYS.genre) || "all",
    language: safeStorageGet(PREF_KEYS.language) || "all",
  });
}

export function saveLocalPreferences(partialPrefs = {}) {
  const current = getPreferences();
  const next = normalizePreferences({ ...current, ...partialPrefs });
  safeStorageSet(PREF_KEYS.mode, next.mode);
  safeStorageSet(PREF_KEYS.genre, next.genre);
  safeStorageSet(PREF_KEYS.language, next.language);
  return next;
}

export function syncPreferencesFromUser(user) {
  const cloudPrefs = user?.user_metadata?.preferences;
  if (!cloudPrefs || typeof cloudPrefs !== "object") {
    return getPreferences();
  }
  return saveLocalPreferences(cloudPrefs);
}

function writeCache(key, data) {
  try {
    safeStorageSet(`${CACHE_PREFIX}${key}`, JSON.stringify(data));
  } catch {}
}

function readCache(key, fallback = null) {
  try {
    const raw = safeStorageGet(`${CACHE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveLastResult(result) {
  if (!result) return;
  try {
    safeStorageSet(
      LAST_RESULT_KEY,
      JSON.stringify({ ...result, savedAt: new Date().toISOString() })
    );
  } catch {}
}

export function getLastResult() {
  try {
    const raw = safeStorageGet(LAST_RESULT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isNetworkOrOfflineError(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("timeout")
  );
}

async function getCurrentUserOfflineSafe() {
  if (!isSupabaseConfigured() || !supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) return data.user;
  } catch {}
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user || null;
  } catch {
    return null;
  }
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
  try {
    const { data, error } = await sb.auth.getUser();
    if (!error && data?.user) {
      return data.user;
    }
    if (error && !isNetworkOrOfflineError(error)) {
      throw new Error("Please log in again.");
    }
  } catch (err) {
    if (!isNetworkOrOfflineError(err)) {
      throw err;
    }
  }

  const { data: sessionData } = await sb.auth.getSession();
  if (sessionData?.session?.user) {
    return sessionData.session.user;
  }
  throw new Error("Please log in again.");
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

export async function sendPasswordReset(email) {
  const sb = requireSupabase();
  const trimmed = (email || "").trim();
  if (!trimmed) {
    throw new Error("Please enter your email address.");
  }
  const { error } = await sb.auth.resetPasswordForEmail(trimmed, {
    redirectTo: getAuthRedirectUrl(),
  });
  if (error) throw error;
}

export async function updatePassword(newPassword) {
  const sb = requireSupabase();
  if (!newPassword || newPassword.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }
  const { data, error } = await sb.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

export async function updateProfile({ name, preferences } = {}) {
  const sb = requireSupabase();
  const currentUser = await requireUser();
  const currentMeta = currentUser.user_metadata || {};
  const nextData = { ...currentMeta };

  if (typeof name === "string") {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("Display name cannot be empty.");
    }
    nextData.name = trimmedName;
  }

  if (preferences && typeof preferences === "object") {
    const normalized = saveLocalPreferences(preferences);
    nextData.preferences = normalized;
  }

  const { data, error } = await sb.auth.updateUser({ data: nextData });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data?.session?.user) {
    syncPreferencesFromUser(data.session.user);
  }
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

async function fetchWithCache(cacheKey, loader) {
  try {
    const result = await loader();
    writeCache(cacheKey, result);
    return result;
  } catch (err) {
    const cached = readCache(cacheKey);
    if (cached && isNetworkOrOfflineError(err)) return cached;
    throw err;
  }
}

export async function getHistory() {
  const sb = requireSupabase();
  const user = await requireUser();
  return fetchWithCache(`history_${user.id}`, async () => {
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
  });
}

export async function getPlaylists() {
  const sb = requireSupabase();
  const user = await requireUser();
  return fetchWithCache(`playlists_${user.id}`, async () => {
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
  });
}

export async function getPlaylistsWithSongs() {
  const sb = requireSupabase();
  const user = await requireUser();
  return fetchWithCache(`playlists_with_songs_${user.id}`, async () => {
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
  });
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
  return fetchWithCache(`playlist_songs_${playlistId}`, async () => {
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
  });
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
  return fetchWithCache(`feedback_${user.id}`, async () => {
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
  });
}

export async function getProfileAndAnalytics() {
  let user = null;
  try {
    user = await requireUser();
  } catch (err) {
    user = await getCurrentUserOfflineSafe();
    if (!user) throw err;
  }

  syncPreferencesFromUser(user);

  const [history, feedback] = await Promise.all([
    getHistory().catch(() => readCache(`history_${user.id}`, [])),
    getFeedback().catch(() => readCache(`feedback_${user.id}`, [])),
  ]);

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
      preferences: syncPreferencesFromUser(user),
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
