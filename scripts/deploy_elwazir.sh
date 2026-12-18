#!/usr/bin/env bash
# Deploy the static site to https://timeline.elwazir.org (self-hosted Caddy).
# No build step: the app is plain HTML/JS/CSS served with relative paths.
set -euo pipefail
cd "$(dirname "$0")/.."

SLUG=timeline
HOST=admin@ssh.elwazir.org
DEST=/mnt/ZFS/elwazir-apps/www/$SLUG
SSH_CMD='ssh -o ProxyCommand="cloudflared access ssh --hostname %h"'

OUT=$(mktemp -d)
chmod 755 "$OUT"
trap 'rm -rf "$OUT"' EXIT

cp index.html app.js data.js data_imams.js style.css sw.js manifest.json icon-512.png "$OUT"/
rsync -a --include='*/' --include='*.mp3' --include='manifest.json' --exclude='*' audio/ "$OUT/audio/"

[ -f "$OUT/index.html" ] || { echo "index.html missing; refusing to deploy" >&2; exit 1; }

eval "$SSH_CMD $HOST mkdir -p $DEST"
rsync -az --delete --exclude='.*' -e "$SSH_CMD" "$OUT"/ "$HOST:$DEST/"
echo "Deployed to https://$SLUG.elwazir.org/"
