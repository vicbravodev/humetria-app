#!/usr/bin/env bash
# Prints the id of the EAS build of <profile> for <platform> whose runtime version is this checkout's native fingerprint
# (app.json: runtimeVersion.policy = fingerprint), or nothing when no build runs this native code. An update over the air
# only reaches builds with the same fingerprint, so nothing printed means this change needs a new build.
#
#   scripts/release/build-for-fingerprint.sh <profile> <ios|android> [finished]
#
# By default a build still in the queue or building counts (it will take the update once installed); with "finished", only
# builds that are done.
set -euo pipefail

profile="$1"
platform="$2"
mode="${3:-any}"

runtime="$(npx expo-updates runtimeversion:resolve --platform "$platform" | tail -n 1 | jq -r '.runtimeVersion')"
if [[ -z "$runtime" || "$runtime" == "null" ]]; then
  echo "No se pudo calcular la huella nativa de $platform." >&2
  exit 1
fi

if [[ "$mode" == "finished" ]]; then
  wanted='["FINISHED"]'
else
  wanted='["FINISHED","IN_PROGRESS","IN_QUEUE","NEW"]'
fi

npx eas build:list --platform "$platform" --build-profile "$profile" --runtime-version "$runtime" --limit 20 --json --non-interactive \
  | jq -r --argjson wanted "$wanted" '[.[] | select(.status as $status | $wanted | index($status))][0].id // empty'
