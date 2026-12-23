#!/bin/bash
set -eu

cd "$HOME/dotfiles/pi"
dest="$HOME/.pi"

if [[ -d "$dest/agent" && ! -L "$dest/agent" ]]; then
  echo "$dest/agent is a real directory: move its contents into $PWD/agent first" >&2
  exit 1
fi

mkdir -p "$dest"
ln -sfn "$PWD/agent" "$dest/agent"
ln -sfn "$PWD/web-search.json" "$dest/web-search.json"

[[ -e agent/settings.json ]] || cp defaults.json agent/settings.json

while IFS= read -r package || [[ -n "$package" ]]; do
  [[ -n "$package" ]] || continue
  pi install "$package" </dev/null
done < packages.txt

pi update --extensions </dev/null

if ! herdr integration status | grep -q '^pi: current'; then
  herdr integration install pi
fi
