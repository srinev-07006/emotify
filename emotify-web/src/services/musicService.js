import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { getFeedback, getPlaylistsWithSongs } from "./dataService";

const MATCH_QUERIES = {
  happy: ["happy feel good", "upbeat pop hits", "good vibes summer"],
  sad: ["sad songs ballads", "melancholy acoustic", "heartbreak chill"],
  angry: ["heavy rock metal", "intense workout rock", "hard rock rage"],
  neutral: ["lofi chill beats", "ambient study instrumental", "chillhop relax"],
  fear: ["dark ambient cinematic", "moody atmospheric", "thriller soundtrack"],
  surprise: ["energetic dance hits", "electronic party upbeat", "high energy pop"],
  disgust: ["alternative grunge indie", "90s alternative rock", "edgy indie rock"],
};

const UPLIFT_QUERIES = {
  happy: ["happy feel good", "upbeat dance pop", "party mood booster"],
  sad: ["uplifting acoustic feel good", "comfort warm indie", "hopeful positive pop"],
  angry: ["calm lofi chill", "peaceful acoustic guitar", "relaxing ambient chill"],
  neutral: ["feel good chill pop", "upbeat indie groove", "fresh morning vibes"],
  fear: ["calming piano ambient", "peaceful instrumental relax", "warm acoustic calm"],
  surprise: ["feel good pop groove", "energetic indie dance", "upbeat vibes"],
  disgust: ["fresh upbeat indie pop", "clean acoustic chill", "feel good classics"],
};

const GENRE_TERMS = {
  pop: "pop",
  rock: "rock",
  lofi: "lofi",
  indie: "indie",
  hiphop: "hip hop",
  electronic: "electronic",
};

const TARGET_COUNT = 20;
const CANDIDATE_POOL_SIZE = 45;
const MAX_PER_ARTIST = 2;

export function buildQuery(emotion, mode = "match", genre = "all") {
  const normEmotion = (emotion || "").trim().toLowerCase();
  const pool = mode === "uplift" ? UPLIFT_QUERIES : MATCH_QUERIES;
  const variants = pool[normEmotion] || ["popular music"];
  const base = variants[Math.floor(Math.random() * variants.length)];

  const genreTerm = GENRE_TERMS[(genre || "").trim().toLowerCase()];
  if (genreTerm && !base.toLowerCase().includes(genreTerm)) {
    return `${base} ${genreTerm}`;
  }
  return base;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function nativeGetJson(url) {
  const res = await CapacitorHttp.get({ url });
  if (typeof res.data === "string") {
    return JSON.parse(res.data);
  }
  return res.data;
}

async function fetchJson(url) {
  if (Capacitor.isNativePlatform()) {
    return nativeGetJson(url);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function mapDeezerTrack(item) {
  const album = item.album || {};
  return {
    title: item.title,
    artist: (item.artist && item.artist.name) || "",
    album: album.title || null,
    albumArt: album.cover_medium || album.cover_big || album.cover || null,
    spotifyUrl: item.link || null,
    previewUrl: item.preview || null,
    source: "deezer",
  };
}

function mapItunesTrack(item) {
  return {
    title: item.trackName,
    artist: item.artistName || "",
    album: item.collectionName || null,
    albumArt: item.artworkUrl100 || null,
    spotifyUrl: item.trackViewUrl || null,
    previewUrl: item.previewUrl || null,
    source: "itunes",
  };
}

async function searchDeezerCurated(query, limit) {
  const collected = [];
  const seen = new Set();

  const addUnique = (track) => {
    if (!track.title) return;
    const key = `${track.title}|${track.artist || ""}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      collected.push(track);
    }
  };

  try {
    const plUrl = `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=5`;
    const plResp = await nativeGetJson(plUrl);
    const playlists = shuffle(plResp.data || []);

    let fetched = 0;
    for (const pl of playlists) {
      if (fetched >= 2 || collected.length >= limit) break;
      if (!pl.id || (typeof pl.nb_tracks === "number" && pl.nb_tracks < 8)) {
        continue;
      }
      const tracksUrl = `https://api.deezer.com/playlist/${pl.id}/tracks?limit=${Math.max(25, limit)}`;
      const tracksResp = await nativeGetJson(tracksUrl);
      if (Array.isArray(tracksResp.data) && tracksResp.data.length > 0) {
        fetched += 1;
        for (const item of tracksResp.data) {
          addUnique(mapDeezerTrack(item));
        }
      }
    }
  } catch {}

  if (collected.length < limit) {
    const searchUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
    const searchResp = await nativeGetJson(searchUrl);
    for (const item of searchResp.data || []) {
      addUnique(mapDeezerTrack(item));
    }
  }

  return shuffle(collected).slice(0, limit);
}

async function searchItunesTracks(query, limit) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=${limit}&entity=song`;
    const data = await fetchJson(url);
    return shuffle((data.results || []).map(mapItunesTrack));
  } catch {
    return [];
  }
}

async function fetchCandidateTracks(emotion, mode, genre) {
  const query = buildQuery(emotion, mode, genre);
  if (Capacitor.isNativePlatform()) {
    try {
      const deezer = await searchDeezerCurated(query, CANDIDATE_POOL_SIZE);
      if (deezer.length > 0) return deezer;
    } catch {}
  }
  return searchItunesTracks(query, CANDIDATE_POOL_SIZE);
}

function normalize(val) {
  return typeof val === "string" ? val.trim().toLowerCase() : "";
}

function songKey(title, artist) {
  return `${normalize(title)}|${normalize(artist)}`;
}

export async function recommendTracks(emotion, mode = "match", genre = "all") {
  const candidates = await fetchCandidateTracks(emotion, mode, genre);
  if (candidates.length === 0) return [];

  const dislikedSongs = new Set();
  const likedSongs = new Set();
  const artistAffinity = new Map();

  try {
    const [feedbackList, playlists] = await Promise.all([
      getFeedback(),
      getPlaylistsWithSongs(),
    ]);

    const targetEmotion = normalize(emotion);
    for (const fb of feedbackList) {
      const key = songKey(fb.songTitle, fb.songArtist);
      const artistKey = normalize(fb.songArtist);
      const sameEmotion = targetEmotion === normalize(fb.emotion);

      if (fb.liked === false) {
        dislikedSongs.add(key);
        if (artistKey) {
          artistAffinity.set(
            artistKey,
            (artistAffinity.get(artistKey) || 0) + (sameEmotion ? -2.0 : -1.0)
          );
        }
      } else if (fb.liked === true) {
        likedSongs.add(key);
        if (artistKey) {
          artistAffinity.set(
            artistKey,
            (artistAffinity.get(artistKey) || 0) + (sameEmotion ? 2.5 : 1.0)
          );
        }
      }
    }

    for (const pl of playlists) {
      for (const song of pl.songs || []) {
        const artistKey = normalize(song.artist);
        if (artistKey) {
          artistAffinity.set(
            artistKey,
            (artistAffinity.get(artistKey) || 0) + 1.5
          );
        }
      }
    }
  } catch {}

  let scored = [];
  for (let i = 0; i < candidates.length; i++) {
    const track = candidates[i];
    const key = songKey(track.title, track.artist);
    if (dislikedSongs.has(key)) continue;

    let score = 0;
    if (track.previewUrl) score += 10;
    if (likedSongs.has(key)) score += 3;

    const artistKey = normalize(track.artist);
    if (artistKey) {
      const aff = artistAffinity.get(artistKey) || 0;
      score += Math.min(6, Math.max(-4, aff));
    }
    score -= i * 0.01;
    scored.push({ track, score });
  }

  if (scored.length === 0) {
    scored = candidates.map((track, i) => ({ track, score: -i * 0.01 }));
  }

  scored.sort((a, b) => b.score - a.score);

  const result = [];
  const overflow = [];
  const artistCounts = new Map();

  for (const { track } of scored) {
    if (result.length >= TARGET_COUNT) break;
    const artistKey = normalize(track.artist);
    const count = artistCounts.get(artistKey) || 0;
    if (artistKey && count >= MAX_PER_ARTIST) {
      overflow.push(track);
      continue;
    }
    artistCounts.set(artistKey, count + 1);
    result.push(track);
  }

  for (const extra of overflow) {
    if (result.length >= TARGET_COUNT) break;
    result.push(extra);
  }

  return result;
}
