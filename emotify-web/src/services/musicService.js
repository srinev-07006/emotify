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

const SHORT_MATCH_MOOD = {
  happy: "happy",
  sad: "sad",
  angry: "rock",
  neutral: "chill",
  fear: "ambient",
  surprise: "dance",
  disgust: "indie",
};

const SHORT_UPLIFT_MOOD = {
  happy: "happy",
  sad: "happy",
  angry: "chill",
  neutral: "upbeat",
  fear: "calm",
  surprise: "dance",
  disgust: "upbeat",
};

const GENRE_TERMS = {
  pop: "pop",
  rock: "rock",
  lofi: "lofi",
  indie: "indie",
  hiphop: "hip hop",
  electronic: "electronic",
};

export const GENRES = [
  { id: "all", label: "All" },
  { id: "pop", label: "Pop" },
  { id: "rock", label: "Rock" },
  { id: "lofi", label: "Lo-Fi" },
  { id: "indie", label: "Indie" },
  { id: "hiphop", label: "Hip-Hop" },
  { id: "electronic", label: "Electronic" },
];

export const LANGUAGES = [
  { id: "all", label: "All Languages" },
  { id: "english", label: "English" },
  { id: "hindi", label: "Hindi" },
  { id: "punjabi", label: "Punjabi" },
  { id: "tamil", label: "Tamil" },
  { id: "telugu", label: "Telugu" },
  { id: "spanish", label: "Spanish" },
  { id: "korean", label: "Korean" },
  { id: "japanese", label: "Japanese" },
];

const LANGUAGE_CONFIG = {
  english: { country: "US", term: "" },
  hindi: { country: "IN", term: "hindi" },
  punjabi: { country: "IN", term: "punjabi" },
  tamil: { country: "IN", term: "tamil" },
  telugu: { country: "IN", term: "telugu" },
  spanish: { country: "ES", term: "spanish" },
  korean: { country: "KR", term: "kpop" },
  japanese: { country: "JP", term: "jpop" },
};

const TARGET_COUNT = 20;
const CANDIDATE_POOL_SIZE = 50;
const MAX_PER_ARTIST = 2;

export function getItunesCountry(language = "all") {
  const cfg = LANGUAGE_CONFIG[(language || "").trim().toLowerCase()];
  return cfg ? cfg.country : "";
}

export function buildQuery(
  emotion,
  mode = "match",
  genre = "all",
  language = "all"
) {
  const normEmotion = (emotion || "").trim().toLowerCase();
  const normLang = (language || "all").trim().toLowerCase();
  const langCfg = LANGUAGE_CONFIG[normLang];
  const genreTerm = GENRE_TERMS[(genre || "").trim().toLowerCase()];

  if (langCfg && langCfg.term) {
    const shortPool = mode === "uplift" ? SHORT_UPLIFT_MOOD : SHORT_MATCH_MOOD;
    const moodWord = shortPool[normEmotion] || "hits";
    const parts = [langCfg.term, moodWord];
    if (genreTerm && !parts.includes(genreTerm)) {
      parts.push(genreTerm);
    }
    return parts.join(" ");
  }

  const pool = mode === "uplift" ? UPLIFT_QUERIES : MATCH_QUERIES;
  const variants = pool[normEmotion] || ["popular music"];
  const base = variants[Math.floor(Math.random() * variants.length)];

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

function toHttps(url) {
  return typeof url === "string" ? url.replace(/^http:\/\//i, "https://") : null;
}

async function fetchJson(url) {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url });
    return typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function buildYouTubeMusicUrl(title, artist) {
  const q = [title, artist].filter(Boolean).join(" ").trim();
  return q ? `https://music.youtube.com/search?q=${encodeURIComponent(q)}` : null;
}

export function getExternalTrackUrl(track) {
  if (!track) return null;
  const url = track.spotifyUrl || track.songUrl;
  if (url && !url.includes("music.apple.com")) return url;
  return buildYouTubeMusicUrl(track.title, track.artist);
}

function mapItunesTrack(item) {
  const art = toHttps(item.artworkUrl100);
  return {
    title: item.trackName,
    artist: item.artistName || "",
    album: item.collectionName || null,
    albumArt: art ? art.replace("100x100bb", "300x300bb") : null,
    spotifyUrl: buildYouTubeMusicUrl(item.trackName, item.artistName),
    previewUrl: toHttps(item.previewUrl),
    source: "itunes",
  };
}

async function searchItunesTracks(query, limit, country = "") {
  try {
    let url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=${limit}&entity=song`;
    if (country) {
      url += `&country=${encodeURIComponent(country)}`;
    }
    const data = await fetchJson(url);
    const seen = new Set();
    const tracks = [];

    for (const item of data?.results || []) {
      if (!item?.trackName) continue;
      const mapped = mapItunesTrack(item);
      const key = `${mapped.title}|${mapped.artist}`.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tracks.push(mapped);
      }
    }
    return shuffle(tracks);
  } catch {
    return [];
  }
}

function normalize(val) {
  return typeof val === "string" ? val.trim().toLowerCase() : "";
}

function songKey(title, artist) {
  return `${normalize(title)}|${normalize(artist)}`;
}

export async function recommendTracks(
  emotion,
  mode = "match",
  genre = "all",
  language = "all"
) {
  const country = getItunesCountry(language);
  const query = buildQuery(emotion, mode, genre, language);
  let candidates = await searchItunesTracks(query, CANDIDATE_POOL_SIZE, country);

  // If a narrow genre + language combo returned nothing, retry without genre
  if (candidates.length === 0 && genre !== "all") {
    const fallbackQuery = buildQuery(emotion, mode, "all", language);
    candidates = await searchItunesTracks(
      fallbackQuery,
      CANDIDATE_POOL_SIZE,
      country
    );
  }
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
