#!/bin/bash
set -ex

# ensure config directory exists
mkdir -p "${HOME}"/.config/hunk

# create symlinks
ln -sfv "${HOME}"/dotfiles/hunk/config.toml "${HOME}"/.config/hunk/config.toml

SKILL_DIRS=("${HOME}"/.local/share/mise/installs/hunk/latest/*/skills/hunk-review)
for dir in "$HOME"/{.agents,.claude}/skills; do
  mkdir -p "$dir"
  ln -sfvn "${SKILL_DIRS[0]}" "$dir/hunk-review"
done
