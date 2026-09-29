# Vexa Amplifier — Mac desktop app (Electron) design

## Context

Vexa Amplifier is a two-process web app today:
- `src/` — a Next.js frontend, single-page (`src/app/page.tsx`), no API routes, no
  middleware, no server actions. Purely client-rendered; talks to the backend over
  `fetch()` using `NEXT_PUBLIC_API_URL` (see `src/lib/api.ts`).
- `api/` — a Fastify backend (port 3001) that searches YouTube Music (`ytmusic-api`,
  `yt-search`) and streams/transcodes audio by spawning **yt-dlp** (external binary,
  resolved from `$PATH` or `YTDLP_PATH`) piped through **ffmpeg** (bundled via the
  `ffmpeg-static` npm package, no external install needed).

Goal: package this as a native `.app` for Mac that a user can double-click to open,
with no separate terminal commands and no manual dev-server setup.

## Decisions

These were confirmed with the user before writing this spec:

1. **yt-dlp bundling:** ship a static yt-dlp macOS binary inside the packaged app
   (downloaded at build time), rather than requiring the user to install it via
   Homebrew. The app should work out of the box.
2. **Distribution scope:** local use only — an unsigned `.app` the user builds and
   runs on their own Mac. No Apple Developer account, no code signing, no
   notarization. macOS Gatekeeper will warn once on first launch; right-click → Open
   bypasses it (expected, accepted tradeoff).
3. **Build target:** Apple Silicon only (`arm64`). No Intel/universal build.
4. **Dev workflow:** a single `npm run dev` at the repo root should start the API,
   the Next.js dev server, and the Electron window together — no separate
   per-service commands, no separate `electron:dev` name.

## Architecture

Electron is a thin wrapper around the existing app, not a rewrite.

**Frontend** switches to a static export, since it has no server-only features:
- `next.config.ts` gains `output: 'export'` and `images: { unoptimized: true }`
  (static export can't run the Next.js image-optimization server; remote thumbnails
  — album art from YouTube/Unsplash — render at their original size instead of a
  server-resized one, which is a non-issue for how they're displayed here).
- `next build` now produces a static `out/` directory that Electron loads directly
  with `loadFile` in packaged mode — no Node server needed for the frontend at
  runtime.

**Backend** ships mostly as-is:
- All of `api/`'s dependencies are pure JS (Fastify, ws, ytmusic-api, yt-search,
  uuid, dotenv, @fastify/cors, @fastify/multipart) — no native modules, so nothing
  needs rebuilding against Electron's Node ABI.
- In the packaged app, the backend runs via Electron's `utilityProcess.fork()` API
  (the mechanism Electron provides for running a background Node script without a
  system Node install), with `FFMPEG_PATH` and `YTDLP_PATH` pointed at the binaries
  bundled inside the app's resources.
- `ffmpeg-static`'s binary already ships via npm install, no extra step. yt-dlp does
  not: a build script downloads the official static arm64 macOS yt-dlp release into
  `electron/bin/` before packaging.
- Both binaries are `asarUnpack`'d in the electron-builder config, since they must
  be executable/spawnable, which doesn't work from inside an asar archive.

**Main process** (`electron/main.js`) responsibilities:
- Single-instance lock (prevent two copies of the app fighting over port 3001).
- Start the backend (dev: spawn `node api/src/server.js` as a normal child process;
  packaged: `utilityProcess.fork()` the bundled backend with bundled binary paths).
- Create the `BrowserWindow` and load the frontend (dev: `loadURL('http://localhost:3000')`
  once the Next dev server is ready; packaged: `loadFile` the static export).
- On quit (`before-quit` / `window-all-closed`), kill the backend process so no
  orphaned yt-dlp/ffmpeg/Fastify processes are left running.

**Preload script** (`electron/preload.js`): empty/minimal. The frontend keeps
talking to the backend over plain HTTP to `localhost:3001`, exactly as it does in
the browser today — no privileged IPC bridge is needed for this app.

## File/script layout changes

New top-level `electron/` directory (alongside `src/` and `api/`):
- `electron/main.js`
- `electron/preload.js`
- `electron/bin/` — gitignored; populated at build time by the yt-dlp download script
- `scripts/download-ytdlp-mac.js` — fetches the official arm64 macOS yt-dlp release

New `electron-builder.yml`: mac target `dmg` + `zip`, arm64 only, `asarUnpack` for
the two binaries, `extraResources` for the static `out/` frontend and the `api/`
backend (with its `node_modules`).

Root `package.json`:
- New devDependencies: `electron`, `electron-builder`, `concurrently`, `wait-on`.
- `dev` script changes from `next dev` alone to an orchestrated command that starts
  the API (`api/`'s existing `npm run dev`), the Next dev server, waits for both
  ports to be ready, then launches Electron pointed at `localhost:3000` — one
  command, one window opens automatically.
- New `build:mac` script: static `next build`, then `electron-builder --mac`.

No changes to `api/`'s own source beyond what's already there — it already reads
`YTDLP_PATH`/`FFMPEG_PATH`/`PORT` from env, which the Electron main process sets
appropriately in both dev and packaged mode.

## Testing plan

1. `npm run dev` from repo root → confirm one command brings up the API, the Next
   dev server, and an Electron window that opens automatically showing the app;
   confirm search, playback, and preset save all work (hot reload on frontend edits
   still works, same as plain `next dev` today).
2. `npm run build:mac` → produces `dist/Vexa Amplifier.dmg` (or `.app` inside
   `dist/mac-arm64/`).
3. Quit any running dev servers/terminals entirely. Right-click the packaged `.app`
   → Open (bypassing Gatekeeper's unsigned-app warning). Confirm search, streaming
   playback, and preset save all work with **no** `npm run dev`, no terminal, and no
   system yt-dlp install involved — proving the packaged app is self-contained.
4. Quit the app from the menu/Cmd+Q; confirm (via Activity Monitor or `ps`) that no
   orphaned `node`, `yt-dlp`, or `ffmpeg` processes are left running.

## Out of scope

- Code signing, notarization, auto-update — not needed for local-only use; can be
  revisited later if the user gets an Apple Developer account.
- Windows/Linux builds.
- Rebuilding native Node modules for Electron's ABI — not needed, nothing in `api/`
  is a native module today.
- Changing preset storage from in-memory to persistent — that's an existing
  limitation of `api/src/routes/presets.js` (comment: "in prod these go to
  PostgreSQL"), unrelated to packaging as a desktop app.
