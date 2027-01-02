#!/bin/bash
set -eu

cd "$HOME/dotfiles/pi"
dest="$HOME/.pi"
profile=$(cat "$HOME/dotfiles/.profile" 2>/dev/null || true)

mkdir -p "$dest" "$HOME/.pi-lens"
ln -sfn "$PWD/agent" "$dest/agent"
if [ -n "$profile" ]; then
  ln -sfn "$PWD/mcp_$profile.json" agent/mcp.json
fi
ln -sfn "$PWD/web-search.json" "$dest/web-search.json"
ln -sfn "$PWD/pi-lens.json" "$HOME/.pi-lens/config.json"

pi update --extensions </dev/null

if ! herdr integration status | grep -q '^pi: current'; then
  herdr integration install pi
fi
