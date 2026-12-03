#!/bin/sh
# Level-5 release smoke check for the built macOS Stackroost.app bundle.
#   sh scripts/e2e/app-smoke.sh [path/to/Stackroost.app]
set -eu

APP_PATH="${1:-src-tauri/target/release/bundle/macos/Stackroost.app}"
if [ ! -d "$APP_PATH" ]; then
  echo "app-smoke: bundle not found at $APP_PATH (run 'npm run release' first)" >&2
  exit 1
fi

echo "app-smoke: launching $APP_PATH"
open -n "$APP_PATH"

i=0
PID=""
while [ "$i" -lt 30 ]; do
  PID=$(pgrep -xi stackroost | head -n 1 || true)
  [ -n "$PID" ] && break
  i=$((i + 1))
  sleep 0.5
done

if [ -z "$PID" ]; then
  echo "app-smoke: Stackroost process did not start within 15s" >&2
  exit 1
fi
echo "app-smoke: running (pid=$PID)"

# Give the WebView a moment to create its main window
sleep 2

# Optional Accessibility window check (gracefully skipped if TCC/Accessibility is unavailable)
WIN_COUNT=$(osascript -e 'tell application "System Events" to count windows of (first process whose unix id is '"$PID"')' 2>/dev/null || echo "SKIP")
if [ "$WIN_COUNT" = "SKIP" ]; then
  echo "app-smoke: osascript window check skipped (Accessibility permission not granted)"
elif [ "$WIN_COUNT" -lt 1 ]; then
  echo "app-smoke: expected >= 1 window, got $WIN_COUNT" >&2
  osascript -e 'tell application "Stackroost" to quit' >/dev/null 2>&1 || kill "$PID" >/dev/null 2>&1 || true
  exit 1
else
  echo "app-smoke: window check passed ($WIN_COUNT window)"
fi

# Quit cleanly
osascript -e 'tell application "Stackroost" to quit' >/dev/null 2>&1 || kill -TERM "$PID" >/dev/null 2>&1 || true

j=0
while [ "$j" -lt 20 ]; do
  if ! kill -0 "$PID" >/dev/null 2>&1; then
    break
  fi
  j=$((j + 1))
  sleep 0.5
done

if kill -0 "$PID" >/dev/null 2>&1; then
  echo "app-smoke: process $PID did not exit cleanly after quit; sending SIGKILL" >&2
  kill -KILL "$PID" >/dev/null 2>&1 || true
  exit 1
fi

# Verify no orphan stackroost processes remain
if pgrep -xi stackroost >/dev/null 2>&1; then
  echo "app-smoke: orphan stackroost process remained after quit" >&2
  exit 1
fi

echo "app-smoke: PASS"
