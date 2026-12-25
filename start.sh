#!/usr/bin/env bash
set -euo pipefail

cd "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -d node_modules ]; then
  echo "Installing dependencies..."
  npm install
fi

PORT="${PORT:-3000}"
URL="http://localhost:${PORT}"
SERVER_PID="$$"

open_browser() {
  if command -v open >/dev/null 2>&1; then
    open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 &
  else
    echo "Open ${URL} in your browser."
  fi
}

# Wait until Next.js responds on /api/health before opening the default browser.
(
  for _ in $(seq 1 60); do
    sleep 0.5
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
      exit 0
    fi
    if command -v curl >/dev/null 2>&1; then
      if curl -fsS "${URL}/api/health" >/dev/null 2>&1; then
        open_browser
        exit 0
      fi
    elif command -v node >/dev/null 2>&1; then
      if node -e "fetch('${URL}/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" 2>/dev/null; then
        open_browser
        exit 0
      fi
    fi
  done
  if kill -0 "$SERVER_PID" 2>/dev/null; then
    open_browser
  fi
) &

echo "Starting Vexa Amplifier on ${URL}..."
exec ./node_modules/.bin/next dev -p "$PORT"
