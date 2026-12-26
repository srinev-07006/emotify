# Emotify

Emotify is a full-stack emotion-based music recommendation web application. It captures short webcam scans, detects facial emotions using an AffectNet-trained EfficientNet-B2 ONNX model (`hsemotion-onnx`), recommends matching tracks via the Deezer API (with iTunes Search API fallback), plays 30-second audio previews directly in the app, and lets users save playlists, track mood history, and rate songs.

---

## Architecture

```
React Web App (emotify-web/)  :3000
        │  JWT-authenticated REST requests
        ▼
Spring Boot API (backend/)    :8080  ──► PostgreSQL (Users, History, Playlists, Feedback)
        │                            ──► Deezer Search API / iTunes Search API
        ▼  POST /predict (base64 frame)
FastAPI + HSEmotion (main.py) :8000
```

1. **Frontend (`emotify-web/`)** — React app using `face-api.js` (`TinyFaceDetector`) for real-time face bounding-box tracking and tight cropping over a 5-second, 6-frame webcam scan, plus a built-in mini audio player for 30-second track previews.
2. **Backend (`backend/`)** — Spring Boot 3.5 (Java 17) REST API handling JWT authentication, confidence-weighted multi-frame emotion aggregation, PostgreSQL persistence, playlist management, analytics, and Deezer/iTunes track lookups.
3. **ML Service (`main.py`)** — FastAPI + `hsemotion-onnx` (`enet_b2_7`) service with OpenCV face extraction and horizontal-flip test-time augmentation, classifying 7 emotions (`angry`, `disgust`, `fear`, `happy`, `neutral`, `sad`, `surprise`).

---

## Features

- **5-Second Multi-Frame Emotion Scan**: Captures 6 webcam frames, crops faces in the browser with `face-api.js`, and computes a percentage mood breakdown (`POST /emotion/detect-multi`).
- **Mood-Matched Music Recommendations**: Maps detected emotions to Deezer track searches (with automatic iTunes Search API fallback) and returns up to 20 tracks per emotion with album art, 30s audio previews, and track links.
- **In-App Audio Preview Player**: Play, pause, and scrub 30-second track previews directly inside Emotify from both the results and playlists screens.
- **Custom Playlists**: Create and delete playlists, add recommended tracks, and remove songs.
- **Mood History & Analytics**: View scan history, dominant mood, emotion distribution percentages, and recent scans.
- **Song Feedback**: Like (👍) or dislike (👎) recommended tracks per emotion and review feedback in your profile.
- **JWT Authentication**: Stateless BCrypt + JWT auth for user registration and login.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Axios, `face-api.js` (TinyFaceDetector) |
| **Backend** | Java 17, Spring Boot 3.5.16, Spring Security, Spring Data JPA, JJWT (`0.11.5`), PostgreSQL |
| **ML Service** | Python 3.11, FastAPI, Uvicorn, `hsemotion-onnx` (`enet_b2_7`), ONNX Runtime, OpenCV, Pillow |
| **Deployment** | Docker (`backend/Dockerfile`, `Dockerfile.py`), Render (`render.yaml`), `backend/Procfile` |

---

## Project Structure

```text
Emotify/
├── main.py                     # FastAPI + DeepFace emotion prediction service
├── requirements.txt            # Python dependencies
├── Dockerfile.py               # Container config for FastAPI service
├── render.yaml                 # Render web service config for FastAPI
├── train.py                    # Experimental FER2013 custom CNN training script
├── test.html                   # Standalone HTML page to test /predict
├── backend/                    # Spring Boot API
│   ├── pom.xml
│   ├── Dockerfile
│   ├── Procfile
│   └── src/main/java/com/emotify/backend/
│       ├── controller/         # Auth, Emotion, Playlist, Profile, Recommend
│       ├── model/              # JPA entities
│       ├── repository/         # Spring Data repositories
│       ├── security/           # JwtFilter, JwtUtil, SecurityConfig
│       └── service/            # Auth, Emotion, Music (iTunes), Playlist, Recommend
└── emotify-web/                # React frontend
    ├── public/models/          # TinyFaceDetector model weights
    └── src/
        ├── api.js              # Axios instance with JWT interceptor
        ├── constants.js        # API base URL configuration
        └── pages/              # Login, Register, Camera, Result, Playlists, History, Profile
```

---

## Getting Started (Local Development)

### Prerequisites
- **Python 3.11**
- **Java 17+** & **Maven** (or Maven Wrapper)
- **Node.js & npm**
- **PostgreSQL** database (local PostgreSQL or Supabase)

### 1. Run the Python ML Service (`:8000`)

```powershell
python -m venv emotion_env
.\emotion_env\Scripts\python.exe -m pip install -r requirements.txt
.\emotion_env\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

Health check: `GET http://localhost:8000/health`

### 2. Run the Spring Boot Backend (`:8080`)

Set the required environment variables (or configure `backend/src/main/resources/application-local.properties` with the `local` profile active):

| Variable | Description | Example / Default |
| --- | --- | --- |
| `DB_URL` | PostgreSQL JDBC URL | `jdbc:postgresql://localhost:5432/emotify` |
| `DB_USERNAME` | Database username | `postgres` |
| `DB_PASSWORD` | Database password | — |
| `JWT_SECRET` | HS256 signing secret (32+ chars) | — |
| `JWT_EXPIRATION` | Token TTL in ms | `604800000` (prod) / `86400000` (local) |
| `PYTHON_SERVICE_URL` | FastAPI base URL | `http://localhost:8000` |

Run with the `local` profile:

```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE = "local"
.\mvnw spring-boot:run
```

*(Note: `spring.jpa.hibernate.ddl-auto=update` automatically creates/updates database tables on startup.)*

### 3. Run the React Frontend (`:3000`)

```powershell
cd emotify-web
npm install
npm start
```

By default, the frontend calls `http://localhost:8080`. To point it to a deployed backend, set `REACT_APP_API_URL` before building or starting.

> **Note on Face Detection Models:** `emotify-web/public/models/` is listed in `.gitignore`. Place the `face-api.js` `tiny_face_detector` model files (`tiny_face_detector_model-weights_manifest.json` and `tiny_face_detector_model-shard1`) in `emotify-web/public/models/` for live face cropping (otherwise the camera falls back to full-frame capture).

Open **`http://localhost:3000`** in your browser, allow camera access, register an account, and start a scan.

---

## Standalone All-in-One Android APK (Zero Backend Servers)

`emotify-web/` can also run completely standalone (without Spring Boot or Python FastAPI) using:
- **On-device AI (`onnxruntime-web`)**: Runs `public/models/enet_b2_7.onnx` directly in WebAssembly alongside `face-api.js` (`TinyFaceDetector`).
- **Supabase Auth & Postgres (`@supabase/supabase-js`)**: Direct authentication and Row-Level Security persistence via [supabase/schema.sql](supabase/schema.sql).
- **Direct Deezer / iTunes API + Capacitor Android (`@capacitor/android`)**: Uses `CapacitorHttp` on Android to call Deezer directly (falling back to iTunes).

### Setup for Standalone / APK Mode
1. Run [supabase/schema.sql](supabase/schema.sql) in your **Supabase Dashboard → SQL Editor** to create the RLS-protected tables (`emotify_history`, `emotify_playlists`, `emotify_playlist_songs`, `emotify_song_feedback`).
2. Copy `emotify-web/.env.example` to `emotify-web/.env.local` and fill in `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY`.
3. Build and sync Capacitor Android:
   ```powershell
   cd emotify-web
   npm run build
   npx cap sync android
   ```
4. Build the `.apk` either locally in **Android Studio** (`emotify-web/android`) or in GitHub Actions via `.github/workflows/build-apk.yml` (add `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` to GitHub Repository Secrets).

---

## API Overview

### Python ML Service (`main.py`)
- `GET /health` — Service health check
- `POST /predict` — Predict emotion from `{ "image": "<base64>" }`

### Spring Boot Backend
All endpoints except `/auth/**` require `Authorization: Bearer <token>`.

- **Auth**
  - `POST /auth/register` — Register a new user (`name`, `email`, `password`)
  - `POST /auth/login` — Authenticate and receive a JWT (`email`, `password`)
- **Emotion & Recommendations**
  - `POST /emotion/detect` — Analyze a single base64 image and return recommended tracks
  - `POST /emotion/detect-multi` — Analyze an array of frames (`images`) and return emotion percentage breakdown + tracks
  - `GET /recommend/{emotion}` — Get iTunes track recommendations for an emotion
  - `GET /history` — Get user's emotion scan history
- **Playlists**
  - `GET /playlists` — List user's playlists
  - `POST /playlists` — Create a playlist (`name`)
  - `GET /playlists/{id}/songs` — List songs in an owned playlist
  - `POST /playlists/{id}/songs` — Add a song to an owned playlist
  - `DELETE /playlists/{id}` — Delete an owned playlist
  - `DELETE /playlists/songs/{songId}` — Remove a song from an owned playlist
- **Profile & Feedback**
  - `GET /profile` — User summary and dominant emotion
  - `GET /profile/analytics` — Mood breakdown percentages and recent scans
  - `POST /profile/feedback` — Submit like/dislike feedback for a song
  - `GET /profile/feedback` — List user's submitted song feedback
