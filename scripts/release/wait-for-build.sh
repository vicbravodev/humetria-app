#!/usr/bin/env bash
# Waits for EAS build <id> to end and prints how it ended: FINISHED (exit 0), or ERRORED, CANCELED or TIMEOUT (exit 1).
# Only that word goes to stdout, so the caller can keep it with $(...); progress and errors go to stderr.
#
#   scripts/release/wait-for-build.sh <build-id>
#
# WAIT_DEADLINE (epoch seconds) is shared by every build of a run, so waiting for two builds in turn fits in the job's
# time; without it the wait lasts 80 minutes. WAIT_POLL_SECONDS is the pause between looks (30 by default).
# eas build:view takes no --non-interactive: with it every look failed and the run polled blind until its timeout.
set -euo pipefail

id="$1"
poll="${WAIT_POLL_SECONDS:-30}"
deadline="${WAIT_DEADLINE:-$(( $(date +%s) + 4800 ))}"
failures=0

while true; do
  status=""
  if out="$(npx eas build:view "$id" --json)" && status="$(jq -r '.status // empty' <<<"$out" 2>/dev/null)" && [[ -n "$status" ]]; then
    failures=0
    case "$status" in
      FINISHED)
        echo "$status"
        exit 0
        ;;
      ERRORED | CANCELED)
        echo "$status"
        exit 1
        ;;
    esac
    echo "Build $id: $status" >&2
  else
    failures=$(( failures + 1 ))
    echo "No se pudo leer el estado del build $id (intento fallido $failures de 3)." >&2
    if (( failures >= 3 )); then
      echo "Se deja de esperar el build $id: EAS no respondió su estado tres veces seguidas." >&2
      exit 1
    fi
  fi
  if (( $(date +%s) >= deadline )); then
    echo "TIMEOUT"
    exit 1
  fi
  sleep "$poll"
done
