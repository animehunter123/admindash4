#!/bin/bash
# stop-dev.sh — stop the admindash4 dev server, for real this time.
#
# Why this version exists (the study bit):
#   The old script did `pkill -9 cargo`, but `cargo run` starts the
#   server as a *child* process, and killing cargo does NOT kill the
#   child. The old server then kept holding port 9999, so the next
#   `./dev.sh` could not bind the port and quietly exited — while the
#   browser kept talking to the old binary. That is exactly how the
#   tree.json `js` error happened: old binary + new data file.
#   The old script did try `netstat ... | grep 9999`, but `netstat`
#   is often not installed any more, and its `sed` parse is fragile.
#   This version finds the listener with `ss` (the tool you already
#   used by hand) and kills that exact PID — then proves the port
#   is free before it finishes.
#
# Usage: ./stop-dev.sh            (stops whatever holds port 9999)
#        PORT=8080 ./stop-dev.sh  (another port, e.g. Docker's 8080)

PORT="${PORT:-9999}"

echo "Looking for the server on port $PORT..."

# `ss -ltnp` lists listening TCP sockets with the owning PID.
# (Run as root, or as the user who started the server, so the
#  pid=... part is visible.)
PID=$(ss -ltnp 2>/dev/null | grep ":$PORT " | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1)

if [ -z "$PID" ]; then
  echo "Port $PORT is already free — nothing to stop."
else
  echo "Found PID $PID on port $PORT:"
  ps -p "$PID" -o pid,ppid,etime,cmd 2>/dev/null || true
  kill "$PID" 2>/dev/null          # polite first: let it shut down cleanly
  for _ in 1 2 3 4 5; do
    kill -0 "$PID" 2>/dev/null || break
    sleep 1
  done
  if kill -0 "$PID" 2>/dev/null; then
    echo "Still there after 5s — forcing it:"
    kill -9 "$PID" 2>/dev/null || true
    sleep 1
  fi
fi

# Clean up the helpers `dev.sh` started (the frontend watcher).
# Best-effort: failing to match anything is fine.
pkill -f 'npm run watch' 2>/dev/null || true

# Prove it: the port must be free before the next `./dev.sh`.
if ss -ltnp 2>/dev/null | grep -q ":$PORT "; then
  echo "WARNING: something is STILL on port $PORT:"
  ss -ltnp | grep ":$PORT "
  exit 1
else
  echo "Port $PORT is free. Safe to run ./dev.sh."
fi




