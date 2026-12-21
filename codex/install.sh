#!/bin/bash
set -euo pipefail

src="$HOME/dotfiles/codex"
dest="$HOME/.codex"
mkdir -p "$dest"

config=$(mktemp "$dest/config.toml.XXXXXX")
trap 'rm -f "$config"' EXIT
cat "$src/config.toml" > "$config"

case $(<"$HOME/dotfiles/.profile") in
    work) root="$HOME/Work/git" ;;
    private) root="$HOME/Coding" ;;
    *) echo "Unknown dotfiles profile" >&2; exit 1 ;;
esac

printf '\n[projects]\n' >> "$config"
if [[ -d "$root" ]]; then
    root=$(cd -P "$root" && pwd)
    find "$root" -name .git -prune -print0 | LC_ALL=C sort -z |
        while IFS= read -r -d '' marker; do
            repo=${marker%/.git}
            top=$(git -C "$repo" rev-parse --show-toplevel 2>/dev/null) || continue
            [[ "$top" == "$repo" ]] || continue
            printf '%s' "$repo" | jq -Rs -r '@json + ".trust_level = \"trusted\""'
        done >> "$config"
fi
mv -f "$config" "$dest/config.toml"

ln -sfv "$HOME/.agents/AGENTS.md" "$dest/AGENTS.md"
ln -sfv "$src/hooks.json" "$dest/hooks.json"
