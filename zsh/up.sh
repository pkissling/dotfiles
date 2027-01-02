#!/usr/bin/env bash
# Update this machine, home-server and diskstation in parallel; full logs in ~/.cache/up
logs=~/.cache/up
coding=$(cd -P ~/dotfiles/.. && pwd)
names=(localhost home-server diskstation)
bar=████████████████████░░░░░░░░░░░░░░░░░░░░

reachable() { ssh -o BatchMode=yes -o ConnectTimeout=3 "$1" true || { echo skipped; exit 0; }; }
localhost() { cd ~/dotfiles && git pull --rebase origin main && make; }
# `up` is an alias there, hence the interactive shell; -tt makes ctrl-c stop the remote run too
home-server() { reachable home-server; ssh -tt home-server 'zsh -ic up'; }
# DSM has no `up`: it is deployed from here
diskstation() { reachable diskstation; just --justfile "$coding/home-network-utilities/justfile" diskstation; }

# drops escape sequences, overwritten progress output and blank lines, which would garble the view
clean() { perl -ne 'BEGIN { $| = 1 } s/\e\[[0-?]*[ -\/]*[@-~]|\e\].*?(\a|\e\\)|\e.//g; s/\r+$//; s/.*\r//; print if /\S/'; }
succeeded() { [ "$(tail -n 1 "$1" 2>/dev/null)" = '✔ done' ]; }
failed() { tail -n 1 "$1" 2>/dev/null | grep -q '^✘ failed'; }

# the failing step and its errors, without the follow-up noise of the tools wrapping it
errors() {
  awk '
    /^(\+|TASK \[)/ { step = $0; n = 0; next }
    / WARN |ERROR (Version:|Run with)|^make(\[[0-9]+\])?: |^error: recipe / { next }
    tolower($0) ~ /(^|[^a-z])(error|fatal)([^a-z]|$)|✗/ { found[++n] = $0 }
    END { if (n) { if (step) print step; for (i = 1; i <= n && i <= 3; i++) print found[i] } }
  ' "$1" | grep . || tail -n 5 "$1" | sed '$d'
}

view() {
  for job in "${names[@]}"; do
    log=$logs/$job.log
    # shortcut: progress is output lines relative to the last successful run, count real steps if that is too rough
    total=$(cat "$log.last" 2>/dev/null | wc -l)
    percent=$(( total ? $(wc -l < "$log") * 100 / total : 0 ))
    if succeeded "$log"; then percent=100; elif (( percent > 99 )); then percent=99; fi
    color=34 status=$(printf '%3d%%' "$percent") lines=$(tail -n 5 "$log")
    if failed "$log"; then
      color=31 status='✘ failed' lines=$(errors "$log"; echo "full log: $log")
    fi
    printf '\e[1;%dm%-12s %s %s\e[0m\n' "$color" "$job" "${bar:20 - percent / 5:20}" "$status"
    awk '{ print "  " substr($0, 1, 200) } END { while (NR++ < 5) print "" }' <<< "$lines"
  done
}

mkdir -p -m 700 "$logs"
trap 'trap "" TERM; kill 0; exit 130' INT TERM
for job in "${names[@]}"; do
  log=$logs/$job.log
  succeeded "$log" && mv "$log" "$log.last"
  : > "$log"
  { "$job" </dev/null 2>&1 && echo '✔ done' || echo "✘ failed: $log"; } | clean > "$log" &
done

# alternate screen without line wrapping
printf '\e[?1049h\e[?7l'
trap 'printf "\e[?7h\e[?1049l"; view' EXIT
while [ -n "$(jobs -r)" ]; do
  frame=$(view)
  # redraw only on change, so a sudo password prompt is not wiped immediately
  [ "$frame" = "$previous" ] || printf '\e[H\e[J%s\n' "$frame"
  previous=$frame
  sleep 0.2
done
for job in "${names[@]}"; do
  if failed "$logs/$job.log"; then exit 1; fi
done
