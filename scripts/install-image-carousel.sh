#!/usr/bin/env bash
# Install and test the image_carousel Pi extension on this machine.
# Safe to re-run: it only fast-forwards the repository and edits nothing else but the
# extension list in ~/.pi/agent/settings.json (adds the carousel line if it is missing).
# Usage: install-image-carousel.sh            install and test on this machine
#        install-image-carousel.sh thinkpad   do the same on another machine over ssh
set -euo pipefail

if [ $# -gt 0 ]; then
  exec ssh "$1" bash -ic "'$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/install-image-carousel.sh'"
fi

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SETTINGS="${PI_SETTINGS:-$HOME/.pi/agent/settings.json}"
EXT="$REPO/extensions/image-carousel/index.ts"

echo "1/4 Update $REPO"
git -C "$REPO" fetch -q origin
git -C "$REPO" merge --ff-only -q '@{u}' || { echo "Cannot fast-forward (local commits?). Stop."; exit 1; }
git -C "$REPO" log --oneline -1

echo "2/4 Register the extension in $SETTINGS"
if [ ! -f "$SETTINGS" ]; then
  echo "No settings file at $SETTINGS; is Pi installed here?"; exit 1
fi
if grep -qF "$EXT" "$SETTINGS"; then
  echo "already registered"
else
  EXT="$EXT" SETTINGS="$SETTINGS" node -e '
    const fs = require("fs");
    const file = process.env.SETTINGS;
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    s.extensions = [...(s.extensions || []), process.env.EXT];
    fs.writeFileSync(file, JSON.stringify(s, null, 2) + "\n");
  '
  echo "added"
fi

echo "3/4 Run the carousel tests"
cd "$REPO"
if [ ! -d node_modules ]; then
  echo "skipped: no node_modules here (the tests need 'npm install' in $REPO). Pi loads the extension without it."
  echo "4/4 Done. Quit and restart Pi to load the carousel."
  exit 0
fi
# Some system Node builds lack TypeScript support; fall back to the newest nvm Node that has it.
if ! node -p "process.features.typescript" 2>/dev/null | grep -qv "^false$\|^undefined$"; then
  for n in $(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -rV); do
    if "$n/node" -p "process.features.typescript" 2>/dev/null | grep -qv "^false$\|^undefined$"; then export PATH="$n:$PATH"; break; fi
  done
fi
node --experimental-strip-types --no-warnings --test --test-reporter=tap test/image-carousel/*.test.ts > /tmp/image-carousel-test.log 2>&1 \
  || { grep -E '^not ok' /tmp/image-carousel-test.log | head; echo "TESTS FAILED (full log: /tmp/image-carousel-test.log)"; exit 1; }
grep -E '^# (tests|pass|fail)' /tmp/image-carousel-test.log

echo "4/4 Done. Quit and restart Pi, then ask:"
echo '  "Show me the images in <folder> in a carousel."'
echo '  Keys: arrows move, Tab layout, / filter, p pick, x reject, 1-5 stars, z zoom, w swipe, i info, Enter actions, Esc close.'
