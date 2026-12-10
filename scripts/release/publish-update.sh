#!/usr/bin/env bash
# Publishes an update over the air to <channel>, with the API address of the build profile of the same name in eas.json.
# eas update does not read the profiles' env, and without the address the update would talk to localhost.
#
#   scripts/release/publish-update.sh <channel> <ios|android|all> <message> [rollout-percentage]
set -euo pipefail

channel="$1"
platform="$2"
message="$3"
rollout="${4:-}"

api_url="$(jq -r --arg profile "$channel" '.build[$profile].env.EXPO_PUBLIC_API_URL // empty' eas.json)"
if [[ -z "$api_url" ]]; then
  echo "El perfil $channel de eas.json no tiene EXPO_PUBLIC_API_URL: la actualización no sabría a qué servidor hablar." >&2
  exit 1
fi

args=(eas update --channel "$channel" --environment "$channel" --platform "$platform" --message "$message" --non-interactive)
if [[ -n "$rollout" ]]; then
  args+=(--rollout-percentage "$rollout")
fi

EXPO_PUBLIC_API_URL="$api_url" npx "${args[@]}"
