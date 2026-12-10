#!/usr/bin/env bash
# Stops a store build that would not talk to production. Two places run it:
#  - Xcode, in every iOS archive (the "Require EAS" build phase that plugins/with-release-guard.js adds): an archive made
#    outside EAS never reads eas.json, and iOS 1.1.1 (build 2) shipped that way pointing at localhost.
#  - EAS, before installing (`eas-build-pre-install` in package.json): the production profile must carry the production URL.
# Escape hatch for a release build installed by hand against the Mac: HUMETRIA_LOCAL_ARCHIVE=1 (never in a store build).
set -euo pipefail

PRODUCTION_URL="https://humetria.com.mx"

fail() {
  echo "error: $1" >&2
  echo "error: los builds de tienda salen solo de EAS (docs/lanzamiento.md)." >&2
  exit 1
}

if [[ "${HUMETRIA_LOCAL_ARCHIVE:-}" == "1" ]]; then
  echo "Build local a mano (HUMETRIA_LOCAL_ARCHIVE=1): no es para tiendas."
  exit 0
fi

if [[ "${EAS_BUILD:-}" != "true" ]]; then
  fail "este archive no se hizo en EAS: no lleva la URL de producción de eas.json."
fi

if [[ "${EAS_BUILD_PROFILE:-}" == "production" && "${EXPO_PUBLIC_API_URL:-}" != "$PRODUCTION_URL" ]]; then
  fail "el perfil production debe llevar EXPO_PUBLIC_API_URL=$PRODUCTION_URL (trae «${EXPO_PUBLIC_API_URL:-vacía}»)."
fi

echo "API del build: ${EXPO_PUBLIC_API_URL:-$PRODUCTION_URL}"
