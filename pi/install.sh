#!/bin/bash
set -eu

src="$HOME/dotfiles/pi"
dest="$HOME/.pi/agent"
mkdir -p "$dest/extensions/subagent" "$dest/prompts"

settings="$src/settings.json"
if [[ ! -e "$settings" && -f "$dest/settings.json" ]]; then
  cp "$dest/settings.json" "$settings"
fi
tmp=$(mktemp "$dest/settings.XXXXXX")
touch "$settings"
jq -s 'add' "$src/defaults.json" "$settings" > "$tmp"
mv "$tmp" "$settings"
ln -sfn "$settings" "$dest/settings.json"
ln -sfn "$HOME/.agents/AGENTS.md" "$dest/AGENTS.md"
ln -sfn "$src/subagents.json" "$dest/extensions/subagent/config.json"
for file in "$src"/APPEND_SYSTEM.md "$src"/prompts/*.md "$src"/extensions/*.ts; do
  ln -sfn "$file" "$dest/${file#"$src/"}"
done

if [[ $(cat "$HOME/dotfiles/.profile") == work ]]; then
  ln -sfn "$src/mcp.json" "$dest/mcp.json"
fi

while IFS= read -r package || [[ -n "$package" ]]; do
  [[ -n "$package" ]] || continue
  pi install "$package" </dev/null
done < "$src/packages.txt"

pi update --extensions </dev/null

if ! herdr integration status | grep -q '^pi: current'; then
  herdr integration install pi
fi
