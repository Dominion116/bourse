#!/usr/bin/env bash
# Runs the keeper every five minutes for the given number of minutes. Zero makes one visit.
# Every visit is a new process, so one that fails or hangs cannot affect the next. It ends with an error if the last visit failed.
set -uo pipefail

every=${KEEPER_EVERY_SECONDS:-300}
end=$((SECONDS + ${1:-0} * 60))
visits=0 failed=0

while :; do
  began=$SECONDS
  visits=$((visits + 1))
  echo "Visit $visits, $(date -u '+%H:%M:%S') UTC"
  if timeout --kill-after=10 600 npm run --silent keeper; then last=0; else last=1; failed=$((failed + 1)); echo "::warning::Visit $visits had a problem."; fi
  next=$((began + every))
  if ((next < SECONDS)); then next=$SECONDS; fi
  if ((next >= end)); then break; fi
  sleep $((next - SECONDS))
done

echo "Visits: $visits. Visits with a problem: $failed."
if [ -n "${GITHUB_OUTPUT:-}" ] && ((${1:-0} > 0)); then echo 'finished=true' >> "$GITHUB_OUTPUT"; fi
exit "$last"
