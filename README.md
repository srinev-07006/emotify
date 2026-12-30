# Emotify

Emotify is an all-in-one emotion-based music recommendation app for **Web** and **Android (APK)**. It captures short webcam scans, detects facial emotions **100% on-device** using `onnxruntime-web` (`enet_b2_7.onnx`), recommends matching tracks via the iTunes Search API, plays 30-second audio previews directly in the app (with full-track links opening in YouTube Music), and persists users, playlists, mood history, and song feedback with **Supabase**.

---

## Architecture

```text
Emotify App (emotify-web/ — React + Capacitor Android)
  ├── Face Cropping       ──► @vladmandic/face-api (TinyFaceDetector)
  ├── Emotion AI          ──► Native Java onnxruntime-android on APK / onnxruntime-web WASM on Web (enet_b2_7.onnx, 7 emotions)
  ├── Music Search        ──► iTunes Search API (30s previews) + YouTube Music (full tracks)
  └── Auth & Persistence  ──► Supabase Auth + Postgres RLS (emotify_* tables)
```

---

## Features

- **On-Device Multi-Frame Emotion Scan**: Captures 6 frames over 5 seconds, tightly crops faces in the browser, runs `enet_b2_7.onnx` with horizontal-flip test-time augmentation, and computes a confidence-weighted emotion breakdown (`angry`, `disgust`, `fear`, `happy`, `neutral`, `sad`, `surprise`).
- **Match vs. Uplift Modes, Genre & Language Filters**: Choose between matching your mood or lifting it, filter by genre (`Pop`, `Rock`, `Lo-Fi`, `Indie`, `Hip-Hop`, `Electronic`) and language (`English`, `Hindi`, `Punjabi`, `Tamil`, `Telugu`, `Spanish`, `Korean`, `Japanese`), and refresh tracks anytime without re-scanning.
- **Personalized Recommendations**: Filters out tracks you've disliked (`👎`), boosts artists you've liked (`👍`) or saved to playlists, prioritizes playable previews, and caps results to max 2 tracks per artist.
- **In-App 30s Audio Preview Player**: Play, pause, and scrub 30-second previews directly inside Emotify across Results and Playlists.
- **Account Settings, Password Reset & Synced Defaults**: Reset forgotten passwords via email/deep link, update your display name and password, and sync default mode, genre, and language preferences across devices via Supabase user metadata.
- **Offline Cache & PWA Installability**: Caches playlists, history, feedback, and your last scan locally for offline viewing, plus a web app manifest and production service worker for browser installation alongside the Capacitor Android APK.
- **Supabase Auth + Deep Linking**: Email/password login and signup with Row-Level Security and Android deep-link support (`com.emotify.app://auth-callback`).

---

## Project Structure

```text
Emotify/
├── .github/workflows/build-apk.yml   # GitHub Actions CI for building Android debug APK
├── supabase/
│   ├── schema.sql                    # Supabase RLS tables (emotify_*)
│   └── migrate_from_springboot.sql   # Optional migration from legacy Spring Boot tables
└── emotify-web/                      # React + Capacitor Android app
    ├── android/                      # Capacitor Android native project
    ├── capacitor.config.json
    ├── .env.example
    ├── public/
    │   ├── models/                   # TinyFaceDetector weights + enet_b2_7.onnx
    │   └── ort/                      # Single-threaded ONNX Runtime WASM binary
    └── src/
        ├── App.js                    # Navigation, deep links, global audio playback
        ├── supabaseClient.js         # Supabase client config
        ├── components/               # AudioPlayerBar
        ├── pages/                    # Login, Register, Camera, Result, Playlists, History, Profile
        └── services/                 # emotionDetector, musicService, dataService
```

---

## Getting Started

### 1. Set Up Supabase
1. Run [supabase/schema.sql](supabase/schema.sql) in **Supabase Dashboard → SQL Editor** to create the RLS-protected tables (`emotify_history`, `emotify_playlists`, `emotify_playlist_songs`, `emotify_song_feedback`).
2. In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:3000/**` (for local web) and `com.emotify.app://auth-callback` (for Android deep links) to **Redirect URLs** — or disable **Confirm email** under **Providers → Email** for instant signup.

### 2. Configure Environment Variables
Copy `emotify-web/.env.example` to `emotify-web/.env.local`:

```env
DISABLE_ESLINT_PLUGIN=true
REACT_APP_SUPABASE_URL=https://<your-project-ref>.supabase.co
REACT_APP_SUPABASE_ANON_KEY=<your-anon-public-key>
```

### 3. Run Locally (Web)
```powershell
cd emotify-web
npm install
npm start
```
Open **`http://localhost:3000`**.

### 4. Build Android APK
- **Via GitHub Actions (no Android Studio required):** Add `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` under **GitHub Repo → Settings → Secrets and variables → Actions**, push to `main`, and download the `emotify-android-debug-apk` artifact from the **Build Android APK** workflow.
- **Locally with Android Studio:**
  ```powershell
  cd emotify-web
  npm run build
  npx cap sync android
  ```
  Open `emotify-web/android` in Android Studio and run **Build → Build APK(s)**.
