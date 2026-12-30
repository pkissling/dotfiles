#!/bin/bash
set -ex

# create symlinks
ln -sfv "${HOME}"/dotfiles/agents/AGENTS.md "${HOME}"/.agents/AGENTS.md
ln -sfv "${HOME}"/dotfiles/agents/AGENTS.local.md "${HOME}"/.agents/AGENTS.local.md
