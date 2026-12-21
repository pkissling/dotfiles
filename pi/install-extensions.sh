#!/bin/bash
set -eu

pi install npm:claude-code-pi
pi install npm:@dietrichgebert/ponytail
if ! herdr integration status | grep -q '^pi: current'; then
  herdr integration install pi
fi
