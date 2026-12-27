#!/bin/bash
set -eu

cd "$HOME/dotfiles/pi"
dest="$HOME/.pi"
profile=$(cat "$HOME/dotfiles/.profile" 2>/dev/null || echo private)

mkdir -p "$dest" "$HOME/.pi-lens"
ln -sfn "$PWD/agent" "$dest/agent"
ln -sfn "$PWD/mcp_$profile.json" agent/mcp.json
ln -sfn "$PWD/web-search.json" "$dest/web-search.json"
ln -sfn "$PWD/pi-lens.json" "$HOME/.pi-lens/config.json"

if [[ ! -e agent/settings.json ]]; then
  if [[ -x /bin/zsh ]]; then
    cp defaults.json agent/settings.json
  else
    jq 'del(.shellPath, .shellCommandPrefix)' defaults.json > agent/settings.json
  fi
fi

while IFS= read -r package || [[ -n "$package" ]]; do
  [[ -n "$package" ]] || continue
  pi install "$package" </dev/null
done < packages.txt

pi update --extensions </dev/null

if ! herdr integration status | grep -q '^pi: current'; then
  herdr integration install pi
fi
