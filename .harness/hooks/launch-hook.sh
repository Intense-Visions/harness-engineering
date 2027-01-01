#!/bin/sh
{ # The braces make sh reject a file that was cut off, which would otherwise exit 0.
# launch-hook.sh <kind> <script>: find a Node.js 22 or later and run a harness hook with it.
#
# The host runs hook commands with its own environment, where a Node.js that comes from a
# version manager is often not on PATH. A hook that cannot start exits 127, which the host
# treats as "carry on", so a guard would silently stop guarding.
#
# <kind> says what to do when there is no such Node.js:
#   block   a guard: print how to recover on stderr and exit 2, which blocks the tool call
#   notify  tell the user once per session with a systemMessage, and exit 0
#   record  exit 0
# Every failure is appended to .harness/metrics/hook-launch-failures.jsonl.
#
# POSIX sh: runs under dash and bash 3.2. Installed by `harness hooks init`; do not edit.

kind=$1
script=$2
tried='|'
# The CLI's own minimum version.
min_major=22
# An option meant for another program, such as a debugger's preload, would stop every hook.
unset NODE_OPTIONS
# Options inherited through an exported SHELLOPTS: an unset variable or a failed test must not end
# the script, and the search needs file name patterns.
set +efu

# Become the hook, run with the Node.js at $1. Returns only when $1 is not a Node.js that runs
# and has the version the hooks are written for: an older one can fail inside a guard, and a
# guard that fails does not block.
try() {
  case $1 in
    /*)
      # By file name: in a pattern for the whole path, * would also match a directory.
      case ${1##*/} in node | node[0-9]* | node-[0-9]* | node.exe) ;; *) return 0 ;; esac
      ;;
    [A-Za-z]:[/\\]*[/\\]node.exe) ;;
    *) return 0 ;;
  esac
  case $tried in *"|$1|"*) return 0 ;; esac
  tried="$tried$1|"
  [ -f "$1" ] && [ -x "$1" ] || return 0
  version=$("$1" --version 2>/dev/null </dev/null) || return 0
  version=${version#v}
  version=${version%%.*}
  case $version in '' | *[!0-9]* | ?????*) return 0 ;; esac
  [ "$version" -ge "$min_major" ] || return 0
  # Hooks start tools such as npx, which live beside node and need it on PATH. The directory goes
  # last, so that it hides none of the project's own tools. A Windows drive path cannot be a PATH
  # entry here, because of its colon.
  case $1:$PATH: in
    [!/]* | *":${1%/*}:"*) ;;
    *) PATH=$PATH:${1%/*} && export PATH ;;
  esac
  exec "$1" "$script"
}

# Set $major to the major version in the directory name $1, or to nothing.
read_major() {
  major=${1##*/}
  major=${major#v}
  major=${major%%.*}
  case $major in *[!0-9]* | ?????*) major= ;; esac
}

# Try every <dir>/<version>/<suffix> of a usable major version, the highest major first.
try_versions() {
  below=100000
  while :; do
    newest=$((min_major - 1))
    for entry in "$1"/*; do
      read_major "$entry"
      [ -n "$major" ] && [ -x "$entry/$2" ] || continue
      if [ "$major" -gt "$newest" ] && [ "$major" -lt "$below" ]; then newest=$major; fi
    done
    [ "$newest" -ge "$min_major" ] || return 0
    for entry in "$1"/*; do
      read_major "$entry"
      [ "$major" = "$newest" ] && try "$entry/$2"
    done
    below=$newest
  done
}

try_recorded() {
  [ -n "$HOME" ] && [ -f "$HOME/.harness/node-path" ] || return 0
  recorded=
  IFS= read -r recorded 2>/dev/null <"$HOME/.harness/node-path"
  try "${recorded%"$cr"}"
}

# Every node on PATH, not only the first: that one may be too old.
try_path() {
  try "$(command -v node 2>/dev/null)"
  dirs=$PATH:
  while [ -n "$dirs" ]; do
    try "${dirs%%:*}/node"
    dirs=${dirs#*:}
  done
}

try_version_managers() {
  if [ -n "$NVM_DIR" ]; then try_versions "$NVM_DIR/versions/node" bin/node; fi
  [ -n "$HOME" ] || return 0
  try_versions "$HOME/.nvm/versions/node" bin/node
  try_versions "${FNM_DIR:-$HOME/.local/share/fnm}/node-versions" installation/bin/node
  try_versions "$HOME/Library/Application Support/fnm/node-versions" installation/bin/node
  try_versions "$HOME/.fnm/node-versions" installation/bin/node
  try_versions "${ASDF_DATA_DIR:-$HOME/.asdf}/installs/nodejs" bin/node
  try_versions "${MISE_DATA_DIR:-$HOME/.local/share/mise}/installs/node" bin/node
  try_versions "${NODENV_ROOT:-$HOME/.nodenv}/versions" bin/node
  try "$HOME/.volta/bin/node"
}

try_system_locations() {
  try /opt/homebrew/bin/node
  try /usr/local/bin/node
  try /usr/bin/node
  # A Homebrew node@22 that is not linked. The path recorded for it names an exact version,
  # which an upgrade removes.
  for keg in /opt/homebrew/opt/node*/bin/node /usr/local/opt/node*/bin/node; do try "$keg"; done
  try /home/linuxbrew/.linuxbrew/bin/node
  try '/c/Program Files/nodejs/node.exe'
}

cr=$(printf '\r')
try_recorded
try_path
try_version_managers
try_system_locations

# --- No usable Node.js ----------------------------------------------------------------------

LC_ALL=C
hooks_dir=${script%/*}
harness_dir=${hooks_dir%/*}
recover='mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path'

# Set $clean to the characters of $1 that are in [A-Za-z0-9_-], at most 64 of them.
sanitize() {
  rest=$(printf '%.256s' "$1")
  clean=
  while [ -n "$rest" ] && [ "${#clean}" -lt 64 ]; do
    char=${rest%"${rest#?}"}
    rest=${rest#?}
    case $char in [A-Za-z0-9_-]) clean=$clean$char ;; esac
  done
}

# Set $session from the payload on stdin; empty when it has no session_id string.
read_session() {
  session=
  payload=$(cat 2>/dev/null)
  payload=$(printf '%.4096s' "$payload")
  case $payload in *'"session_id"'*) ;; *) return 0 ;; esac
  value=${payload#*'"session_id"'}
  value=${value#*:}
  value=${value# }
  case $value in '"'*) ;; *) return 0 ;; esac
  value=${value#'"'}
  value=${value%%\"*}
  sanitize "$value"
  session=$clean
}

# True when $1 is a directory that is not a symbolic link, creating it if needed.
real_dir() {
  [ ! -L "$1" ] || return 1
  [ -d "$1" ] || mkdir "$1" 2>/dev/null || [ -d "$1" ]
}

record_failure() {
  log=$harness_dir/metrics/hook-launch-failures.jsonl
  real_dir "$harness_dir" && real_dir "$harness_dir/metrics" || return 0
  [ ! -L "$log" ] || return 0
  if [ -e "$log" ]; then
    [ -f "$log" ] || return 0
    size=$(wc -c 2>/dev/null <"$log") || return 0
    [ "$size" -le 1048576 ] || return 0
  fi
  at=$(date -u +%Y-%m-%dT%H:%M:%SZ 2>/dev/null)
  { printf '{"at":"%s","hook":"%s","kind":"%s","session":"%s"}\n' \
    "$at" "$hook" "$kind" "$session" >>"$log"; } 2>/dev/null
  return 0
}

# True for the first caller of this session. Hooks run in parallel, so the create is exclusive.
claim_notice() {
  notices=$harness_dir/cache/hook-launch-notice
  claim=$notices/${session:-unknown}
  real_dir "$harness_dir" && real_dir "$harness_dir/cache" && real_dir "$notices" || return 0
  (set -C && : >"$claim") 2>/dev/null && return 0
  # Taken by another hook: stay quiet. Not writable: say it every time rather than never.
  [ ! -e "$claim" ] && [ ! -L "$claim" ]
}

hook=${script##*/}
sanitize "${hook%.js}"
hook=$clean
case $kind in block | notify) ;; *) kind=record ;; esac
read_session
record_failure

case $kind in
  block)
    cat >&2 <<MESSAGE
harness: this call was blocked because the "$hook" guard could not start: no Node.js 22 or later was found.
To recover, run this in your own terminal, where node is version 22 or later, then retry (no restart needed):
  $recover
If there is no such Node.js, install one first.
To turn the guards off instead, remove the harness entries from .claude/settings.json.
MESSAGE
    exit 2
    ;;
  notify)
    if claim_notice; then
      printf '{"systemMessage":"%s"}\n' "harness hooks are not running in this session: no Node.js 22 or later was found. To fix it, run this in your own terminal, where node is that version: $recover (install it first if there is none). Run harness doctor for details."
    fi
    ;;
esac
exit 0
}
