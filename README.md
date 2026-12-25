# Vexa Amplifier

Vexa Amplifier is a full-stack music player and real-time audio processing studio built with **Next.js 16 / React 19**. It searches YouTube Music for songs, extracts audio streams with `yt-dlp`, processes them on the fly through a configurable `ffmpeg` DSP chain (10-band EQ, bass boost, compressor, limiter, stereo width, and spatial panning), and syncs live listening status to Discord Rich Presence.

---

## How It Works

Vexa Amplifier runs as a unified Next.js App Router application (frontend + server Route Handlers on one port):

```text
┌─────────────────────────────────────────────────────────────┐
│ Frontend — Next.js 16 + React 19 (http://localhost:3000)    │
│                                                             │
│  Sidebar / Home / Search / Liked / Playlists / History      │
│  Audio Studio Drawer (EQ, Dynamics, Enhance) & Queue        │
│  Zustand Store (persisted in localStorage)                  │
│  HTML5 <audio> + MediaSession API + Keyboard Shortcuts      │
└──────────────────────────┬──────────────────────────────────┘
                           │ Same-origin HTTP / Chunked Stream
                           ▼
┌─────────────────────────────────────────────────────────────┐
│ Backend — Next.js Route Handlers (/api/*)                   │
│                                                             │
│  /api/search         ──► ytmusic-api (songs only)           │
│  /api/tracks/:id     ──► yt-search (metadata lookup)        │
│  /api/related/:id    ──► yt-dlp RD mix autoplay             │
│  /api/prefetch/:id   ──► yt-dlp URL cache warm-up           │
│  /api/stream/:id     ──► yt-dlp ──► ffmpeg DSP ──► Stream   │
│  /api/presets        ──► Built-in + in-memory custom presets│
│  /api/discord/presence ─► discord-rpc (local IPC)           │
└─────────────────────────────────────────────────────────────┘
```

### 1. Music Search & Discovery (`src/app/api/search/route.ts`, `src/lib/server/yt.ts`)
- **`GET /api/search?q=...`**: Uses `ytmusic-api` (`searchSongs`) initialized lazily as a singleton, falling back to `yt-search` when YouTube Music is unavailable. Unlike generic YouTube search, YouTube Music's song filter avoids non-music videos such as news clips or speeches, returning up to 20 normalized `Track` objects (`id`, `title`, `artist`, `duration`, `thumbnail`, `sourceUrl`, `sourceType`).
- **`GET /api/tracks/[id]`**: Looks up metadata for a specific YouTube video ID via `yt-search`.
- **`GET /api/related/[id]`**: Fetches related autoplay tracks from YouTube's `RD` mix playlist via `yt-dlp`.

### 2. Streaming & Real-Time Audio DSP (`src/app/api/stream/[id]/route.ts`, `src/lib/server/stream.ts`)
- **Direct URL resolution & caching**: `resolveDirectUrl()` spawns `yt-dlp` (`-f bestaudio[acodec=opus]/bestaudio --print %(acodec)s --print urls --no-playlist`) with optional browser or file cookie flags (`YTDLP_COOKIES_FILE` / `YTDLP_COOKIES_FROM_BROWSER`). If YouTube returns an intermittent bot error, it waits 1 second and retries once. Resolved `googlevideo.com` URLs are cached in memory for **3 hours** (`DIRECT_URL_TTL_MS`), and `GET /api/prefetch/[id]` warms the cache for the next and previous tracks whenever the current track changes.
- **First-chunk validation & expired URL recovery**: `spawnStreamAndWait()` starts `ffmpeg` (from `ffmpeg-static` or `FFMPEG_PATH`) and waits for the first audio byte on `stdout` before sending response headers. If `ffmpeg` fails before producing output (for example, a stale cached URL returning `403`), the server invalidates the cache, forces a fresh `yt-dlp` extraction, and retries once. Once bytes flow, `ff.stdout` is streamed via `ReadableStream` (`createAudioWebStream`) with `SIGKILL` cleanup on client abort or server shutdown.
- **Server-side DSP filter graph (`buildFfmpegArgs`)**:
  - **Input & fast startup**: Uses `-reconnect 1`, `-probesize 32k`, `-analyzeduration 0`, and input-side seeking (`-ss <seconds>`) so playback starts quickly without scanning megabytes of input.
  - **Equalizer & Preamp** (when `enhanced` is on): 10-band parametric `equalizer` filters at `31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000` Hz combined with preamp gain.
  - **Bass & Stereo Width** (when `enhanced` is on): `bass` shelf filter (up to `+12 dB`, configurable frequency and width) and `stereotools=slev=...` side-channel scaling (`0%` mono to `150%` wide).
  - **Spatial Audio** (runs in both `Original` and `Enhanced` modes): Maps continuous `intensity` (`0–1`, labeled `8D` through `100D`) to `apulsator` panning rate/depth plus `aecho` above `0.35`, alongside a dedicated `wtorque` hard-pan sweep preset.
  - **Dynamics** (when `enhanced` is on): `acompressor` with calculated loudness-neutral makeup gain, followed by `alimiter` to prevent clipping after spatial/EQ boosts.
  - **Output encoding**: Encodes to **Lossless FLAC** (`-c:a flac -compression_level 0`, 48 kHz stereo — avoids stacking a second lossy transcode on top of YouTube's source) by default, or **High Opus** (`libopus`, `510k` VBR Ogg, 48 kHz stereo).

### 3. Seamless Playback, Seeking & Cutover (`src/hooks/useAudioPlayer.ts`)
- Because a live `ffmpeg` pipe has no byte-range `Content-Length`, seeking or changing DSP knobs restarts the stream at a new `-ss` timestamp. `offsetMsRef` tracks the stream start offset so UI progress (`offsetMsRef.current + audio.currentTime * 1000`) remains accurate.
- **Gapless background preload (`switchStream`)**: DSP edits debounce for `500 ms` (`SETTINGS_APPLY_DEBOUNCE_MS`). If audio is currently playing, `switchStream` spins up the new stream on a hidden background `Audio` element (`pendingRef`) and only swaps and tears down the old element once `'playing'` fires (or after a `6000 ms` timeout fallback).
- **Seekbar commit-on-release (`src/components/ui/WaveformSeekbar.tsx`)**: Dragging the seekbar updates the thumb locally and sends one `/api/stream/:id` request on pointer release so scrubbing doesn't spawn a burst of `ffmpeg` processes.
- **Single-track repeat**: Defaults to `repeat: 'track'`; when a track ends under `track` repeat, the active element resets to `0` and restarts cleanly while syncing Discord timestamps.

### 4. Client State, Shortcuts & OS Integration
- **State (`src/store/playerStore.ts`)**: Zustand store with `persist` middleware stored under `vexa-amplifier-state` in `localStorage` (schema `version: 4`). Persists volume, repeat/shuffle modes, DSP settings, active preset, liked songs, playlists, recent search tracks, recent history (up to 20 persisted / 50 in memory), drawer visibility, and theme preference.
- **Keyboard shortcuts (`src/hooks/usePlayerShortcuts.ts`)**: Global hotkeys for play/pause (`Space`/`K`), 10s seek (`←`/`→`, accumulated across key repeats with a `280 ms` commit delay), track navigation (`Shift+←`/`→`), `0–9` percentage jumps, shuffle (`S`), repeat (`R`), volume (`↑`/`↓`, `M`), like (`H`), drawers (`Q`, `A`), enhance toggle (`E`), fullscreen (`F`), search focus (`/`), help overlay (`?`), and closing modals/drawers (`Esc`).
- **OS Media Session (`src/hooks/useMediaSession.ts`)**: Integrates hardware media keys, lock-screen / Control Center metadata and position state, and updates `document.title` with live play/pause status.
- **Theming (`src/app/layout.tsx`, `src/app/globals.css`)**: Uses self-hosted `Plus Jakarta Sans` and `JetBrains Mono` via `next/font/google`, CSS custom properties for calm light/dark sage-and-graphite palettes, and a `beforeInteractive` inline script that reads `localStorage` to apply `data-theme` before first paint.

### 5. Discord Rich Presence (`src/lib/server/discordPresence.ts`)
- Connects lazily to the local Discord desktop app over IPC using `discord-rpc` when `DISCORD_CLIENT_ID` is configured in `.env.local`.
- Calls `SET_ACTIVITY` with `type: 2` (`Listening`), track title/artist, thumbnail URL (or `DISCORD_LARGE_IMAGE_KEY`), calculated `start`/`end` timestamps from `duration` and `position` for a real-time progress bar, and a `Play on YouTube` button (plus an optional `Open in Vexa` button when `PUBLIC_APP_URL` is a public non-localhost URL). Falls back to `rpc.setActivity()` if raw `SET_ACTIVITY` fails, and clears activity on pause, stop, or server shutdown.

---

## How We Created Everything

The repository evolved across four main stages recorded in its Git history and working tree:

1. **Initial Two-Process Architecture (`9099fcf`)**
   - Bootstrapped the Next.js App Router frontend alongside a standalone CommonJS Fastify backend (`api/`) so `yt-dlp` and `ffmpeg-static` child-process pipelines stay isolated from browser/React code.
   - Implemented core YouTube Music search, audio streaming with DSP filters, built-in and custom presets, Zustand persistence, EQ band sliders, canvas `SpectrumAnalyzer`, and `BarVisualizer`.
2. **Mac Desktop App Design Spec (`0360cb1`)**
   - Authored [`docs/superpowers/specs/2026-09-29-electron-mac-app-design.md`](docs/superpowers/specs/2026-09-29-electron-mac-app-design.md) defining how to wrap the two-process app as a self-contained Apple Silicon (`arm64`) Electron `.app` using a static frontend export, `utilityProcess.fork()` for the Fastify server, and a bundled `yt-dlp` binary.
3. **Calm UI Redesign, Shortcuts & Platform Upgrades (`bca27c0`)**
   - Replaced the original high-contrast red-on-black theme with a calm sage/graphite palette supporting automatic system light/dark detection and manual toggling.
   - Rebuilt the shell around a labeled sidebar with playlists and engine health indicator, a spotlight Home view, a flat player bar, and a shared right-hand drawer toggling between `QueuePanel` and `Amplifier` studio.
   - Consolidated song rows into reusable `TrackList`, `Artwork`, `Dialog`, `ShortcutsOverlay`, and `Slider` components; added `usePlayerShortcuts` and `useMediaSession`; changed the seekbar to commit on release; and upgraded to **Next.js 16.4.5**, **React 19.3.1**, **Fastify 5.12.8**, and **Zustand 5.1.0**.
4. **Streaming Resilience, Rich Presence & Playback Fixes**
   - Hardened `/api/stream/:id` with `spawnStreamAndWait` + `PassThrough` first-chunk verification and automatic URL refresh retry when cached Google Video URLs expire.
   - Upgraded Discord Rich Presence with `Listening` activity type, cover art thumbnails, live seek/loop-aware timestamps, and YouTube action buttons; enabled `track` repeat by default.
   - Fixed runtime issues: set `images: { unoptimized: true }` in `next.config.ts` to prevent `/_next/image` server-side upstream timeouts on slow `yt3.googleusercontent.com` thumbnails, added `eager` loading on the first Home mix card for LCP compliance, and refined `useAudioPlayer.ts` play/pause/buffering event handling to avoid duplicate `play()` calls and `AbortError` warnings.

---

## Getting Started

### Prerequisites
- **Node.js** (v20+ recommended)
- **`yt-dlp`** installed on `$PATH` (or pointed to via `YTDLP_PATH`)
- **`ffmpeg`** is automatically provided via `ffmpeg-static` (or overridden via `FFMPEG_PATH`)

### Installation

Install dependencies:

```bash
npm install
```

### Configuration (`.env.local`)

Create `.env.local` if you want to customize Discord Rich Presence, binary paths, or YouTube cookies:

```bash
# Optional: Discord Rich Presence
DISCORD_CLIENT_ID=your_discord_application_id
DISCORD_LARGE_IMAGE_KEY=vexa
# PUBLIC_APP_URL=https://your-public-url.example

# Optional: custom binary paths or YouTube cookie authentication
# YTDLP_PATH=/opt/homebrew/bin/yt-dlp
# FFMPEG_PATH=/opt/homebrew/bin/ffmpeg
# YTDLP_COOKIES_FILE=/path/to/cookies.txt
# YTDLP_COOKIES_FROM_BROWSER=chrome
```

### Running in Development

Start the unified Next.js application (`http://localhost:3000`):

```bash
npm run dev
```

Or run the launcher script to start the server and open your default browser automatically:

```bash
./start.sh
```

### Linting & Production Build

```bash
npm run lint
npm run build
npm run start
```

---

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` (also `/health`) | Returns backend health status (`status`, `api`, `timestamp`) |
| `GET` | `/api/search?q=<query>` | Searches YouTube Music songs via `ytmusic-api` |
| `GET` | `/api/related/:id` | Fetches related autoplay songs via `yt-dlp` |
| `GET` | `/api/tracks/:id` | Fetches metadata for a single video ID via `yt-search` |
| `GET` | `/api/stream-url/:id` | Extracts a direct audio URL using `yt-dlp` |
| `GET` | `/api/stream/:id` | Streams `ffmpeg`-processed audio (`audio/flac` or `audio/ogg`); supports `?settings=<json>&t=<seconds>` |
| `GET` | `/api/prefetch/:id` | Pre-resolves and caches the direct stream URL for a track |
| `GET` | `/api/presets` | Lists built-in and custom EQ/DSP presets |
| `POST` | `/api/presets` | Saves a custom preset (stored in memory) |
| `DELETE` | `/api/presets/:id` | Deletes a custom preset |
| `POST` | `/api/discord/presence` | Connects to Discord IPC and updates Rich Presence activity |
| `DELETE` | `/api/discord/presence` | Clears the current Discord Rich Presence activity |

---

## Project Structure

```text
vexa-amp/
├── docs/
│   └── superpowers/specs/
│       └── 2026-09-29-electron-mac-app-design.md
├── src/
│   ├── instrumentation.ts             # Registers Node process shutdown cleanup hooks
│   ├── app/
│   │   ├── api/
│   │   │   ├── discord/presence/route.ts
│   │   │   ├── health/route.ts
│   │   │   ├── prefetch/[id]/route.ts
│   │   │   ├── presets/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/route.ts
│   │   │   ├── related/[id]/route.ts
│   │   │   ├── search/route.ts
│   │   │   ├── stream/[id]/route.ts
│   │   │   ├── stream-url/[id]/route.ts
│   │   │   └── tracks/[id]/route.ts
│   │   ├── globals.css                # Design tokens, light/dark themes, responsive layout
│   │   ├── layout.tsx                 # Fonts, metadata, pre-paint theme script
│   │   └── page.tsx                   # App shell (Sidebar, main views, Studio/Queue drawer, PlayerBar)
│   ├── lib/
│   │   ├── api.ts                     # Typed fetch helpers & stream URL builder
│   │   └── server/
│   │       ├── binaries.ts            # Resolves yt-dlp and ffmpeg-static binary paths
│   │       ├── discordPresence.ts     # Discord RPC client, activity builder, IPC updates
│   │       ├── lifecycle.ts           # Graceful SIGTERM/SIGINT stream & RPC cleanup
│   │       ├── presets.ts             # Built-in & custom DSP presets
│   │       ├── stream.ts              # yt-dlp URL cache, prefetch, ffmpeg DSP streaming
│   │       └── yt.ts                  # YouTube Music search, related mix, track lookup
│   ├── types/
│   │   └── vendor.d.ts                # Type declarations for discord-rpc and yt-search
│   ├── components/
│   │   ├── amplifier/
│   │   │   ├── Amplifier.tsx          # Equalizer, Dynamics, Enhance, Spatial & Quality controls
│   │   │   └── EQBand.tsx             # Individual vertical EQ frequency slider
│   │   ├── layout/
│   │   │   └── Sidebar.tsx            # Navigation, playlists, engine status, theme & shortcuts
│   │   ├── player/
│   │   │   ├── PlayerBar.tsx          # Transport controls, volume, seekbar, drawer toggles
│   │   │   ├── QueuePanel.tsx         # Now playing & Up next queue management
│   │   │   └── SearchPanel.tsx        # Debounced search, mood chips, recent searches
│   │   ├── ui/
│   │   │   ├── Artwork.tsx            # Album/artist artwork & animated playing bars
│   │   │   ├── BarVisualizer.tsx      # CSS bar visualizer
│   │   │   ├── Dialog.tsx             # Portaled modal & CreatePlaylistDialog
│   │   │   ├── ShortcutsOverlay.tsx   # Keyboard shortcuts reference dialog
│   │   │   ├── Slider.tsx             # Styled range slider with origin fill
│   │   │   ├── SpectrumAnalyzer.tsx   # Canvas spectrum visualizer
│   │   │   ├── Spinner.tsx            # Loading indicator
│   │   │   ├── TrackList.tsx          # Shared track rows & context menu
│   │   │   └── WaveformSeekbar.tsx    # Commit-on-release seekbar & time formatter
│   │   └── views/
│   │       ├── HistoryView.tsx        # Recently played tracks with relative timestamps
│   │       ├── HomeView.tsx           # Greeting, spotlight card, Jump back in, mixes, artists
│   │       ├── LibraryView.tsx        # Liked songs collection
│   │       └── PlaylistsView.tsx      # Playlist grid, detail view, mosaic covers
│   ├── hooks/
│   │   ├── useAudioPlayer.ts          # Audio lifecycle, gapless stream cutover, seek & loop
│   │   ├── useMediaSession.ts         # OS media keys, Now Playing metadata & tab title
│   │   └── usePlayerShortcuts.ts      # Global keyboard shortcuts & seek debouncing
│   └── store/
│       └── playerStore.ts             # Zustand store with persisted state & migrations
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── start.sh                           # Starts Next.js and opens http://localhost:3000
└── tsconfig.json
