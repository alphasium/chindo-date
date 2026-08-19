#!/usr/bin/env bash
#
# Build the static-export artifact for GitHub Pages.
#
# WHY THIS SCRIPT EXISTS
#
# `output: 'export'` cannot build the Payload route group. Its API routes read the
# incoming Request and its admin panel uses cookies and Server Actions — all listed
# as unsupported for static export in the Next.js docs. The build fails on them.
#
# So the (payload) route group is moved aside for the duration of the export and
# restored afterwards. A trap restores it even if the build fails or is interrupted,
# because leaving the admin panel missing from a working tree is a nasty surprise.
#
# The Payload *library* is still used during the build: page components call the local
# API to read content from Postgres. Only the HTTP routes are excluded.
#
# Requires a running database with seeded content — the export is a point-in-time
# snapshot of whatever is in the CMS when it runs.
#
# Usage: bash scripts/build-static.sh

set -euo pipefail

cd "$(dirname "$0")/.."

# Next.js loads .env itself, but the helper node script below does not. Load it here
# without executing the file: only KEY=VALUE lines, no command substitution.
# Values already in the environment win, so CI can override without editing .env.
if [[ -f .env ]]; then
  while IFS= read -r line; do
    key="${line%%=*}"
    [[ -n "${!key:-}" ]] || export "$line"
  done < <(grep -E '^[A-Z_][A-Z0-9_]*=' .env)
fi

: "${DATABASE_URL:?[BUILD][ERROR] DATABASE_URL is not set and no .env provides it}"

PAYLOAD_DIR='src/app/(payload)'
PAYLOAD_STASH='.stash-payload-routes'
MEMBER_DIR='src/app/(member)'
MEMBER_STASH='.stash-member-routes'
SLUG_DIR='src/app/(chindo)/[slug]'
SLUG_STASH='.stash-slug-route'

# `mv src dst` where dst is an existing DIRECTORY moves src *inside* it rather than
# renaming onto it — which would bury a duplicate copy of the route group at
# src/app/(payload)/.stash-payload-routes/. That state is reachable if someone
# restores the directory from git while a stash still exists. Refuse instead.
restore_one() {
  local stash="$1" dir="$2"
  [[ -d "$stash" ]] || return 0
  if [[ -e "$dir" ]]; then
    echo "[BUILD][ERROR] Both $dir and $stash exist. Refusing to move one into the" >&2
    echo "[BUILD][ERROR] other. Compare them and remove the stale one by hand." >&2
    return 1
  fi
  mv "$stash" "$dir"
  echo "[BUILD] Restored $dir"
}

restore() {
  # Run all of them even if one fails, so a single bad state does not strand the others.
  restore_one "$PAYLOAD_STASH" "$PAYLOAD_DIR" || true
  restore_one "$MEMBER_STASH" "$MEMBER_DIR" || true
  restore_one "$SLUG_STASH" "$SLUG_DIR" || true
}
trap restore EXIT INT TERM

for stash in "$PAYLOAD_STASH" "$MEMBER_STASH" "$SLUG_STASH"; do
  if [[ -d "$stash" ]]; then
    echo "[BUILD][ERROR] $stash already exists — a previous run did not clean up." >&2
    echo "[BUILD][ERROR] Inspect it and move it back manually before retrying." >&2
    exit 1
  fi
done

# The trap does not fire on SIGKILL, an OOM kill or power loss, so a hard-killed run
# can leave a route group moved aside. The stash directories are gitignored, and a
# repo with no commits shows no deletion in `git status` — so the absence is silent.
# Fail loudly here instead of building a site that is quietly missing its CMS.
for required in "$PAYLOAD_DIR" "$MEMBER_DIR" "$SLUG_DIR"; do
  if [[ ! -d "$required" ]]; then
    echo "[BUILD][ERROR] $required not found." >&2
    echo "[BUILD][ERROR] Either this is the wrong directory, or a previous build was" >&2
    echo "[BUILD][ERROR] killed before its trap ran. Check for .stash-* directories." >&2
    exit 1
  fi
done

echo "[BUILD] Excluding $PAYLOAD_DIR from the static export"
mv "$PAYLOAD_DIR" "$PAYLOAD_STASH"

# Every page in the member area reads the session cookie, which `output: 'export'` cannot
# do — the same reason the Payload route group is excluded. The member area therefore does
# not exist on the Pages demo at all: that artifact is the marketing site, and the real
# application runs on a server. See ADR-0012.
echo "[BUILD] Excluding $MEMBER_DIR from the static export"
mv "$MEMBER_DIR" "$MEMBER_STASH"

# `output: 'export'` fails when a dynamic route generates zero paths. /[slug] serves
# only PUBLISHED content pages, and all three legal pages are correctly unpublished
# until the client supplies real text — so there is genuinely nothing to generate.
# Exclude the route in that state; include it as soon as anything is published.
PUBLISHED_PAGES="$(node scripts/count-published-pages.mjs)"
echo "[BUILD] Published content pages: $PUBLISHED_PAGES"

if [[ "$PUBLISHED_PAGES" -eq 0 ]]; then
  echo "[BUILD][WARN] No published content pages — excluding $SLUG_DIR from the export."
  echo "[BUILD][WARN] Legal pages (Syarat & Ketentuan, Kebijakan Privasi, Pedoman"
  echo "[BUILD][WARN] Komunitas) are unpublished, so their footer links stay hidden."
  mv "$SLUG_DIR" "$SLUG_STASH"
fi

rm -rf .next out

echo "[BUILD] Base path: '${NEXT_PUBLIC_BASE_PATH:-<none>}'"
echo "[BUILD] Site URL:  '${NEXT_PUBLIC_SITE_URL:-<unset>}'"

# EMAIL_ALLOW_FILE_SINK: `next build` runs with NODE_ENV=production, and src/email
# refuses to boot in production with the file-sink transport — a server that cannot send
# password-reset mail should fail loudly rather than at the first reset. A static export
# has no server and sends no mail at all, so the refusal does not apply here.
STATIC_EXPORT=true \
EMAIL_ALLOW_FILE_SINK=true \
NODE_OPTIONS="--no-deprecation --max-old-space-size=8000" \
  npx next build

# GitHub Pages runs Jekyll over the published files by default, and Jekyll ignores
# directories whose names begin with an underscore. Without this file it silently
# drops _next/, serving an unstyled page with no JavaScript.
touch out/.nojekyll
echo "[BUILD] Wrote out/.nojekyll"

echo "[BUILD] Done — artifact in out/"
