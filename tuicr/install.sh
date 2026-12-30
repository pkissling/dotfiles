#!/bin/bash
set -exo pipefail

mkdir -p "${HOME}"/.config/tuicr "${HOME}"/.agents/skills "${HOME}"/.claude/skills

# create symlinks
ln -sfv "${HOME}"/dotfiles/tuicr/config.toml "${HOME}"/.config/tuicr/config.toml

# shortcut: replace with `tuicr skill export` once a release after 0.31.0 ships it
version=$(tuicr --version | awk '{ print $2 }')
curl -fsSL "https://github.com/agavra/tuicr/archive/refs/tags/v${version}.tar.gz" |
  tar -xz -C "${HOME}"/.agents/skills --strip-components=2 "tuicr-${version}/skills/tuicr"
ln -sfvn "${HOME}"/.agents/skills/tuicr "${HOME}"/.claude/skills/tuicr
