#!/usr/bin/env bash
#
# Negative test for scripts/verify-static.sh.
#
# verify-static.sh is the last gate before the site is published. A gate that
# cannot fail is worse than no gate, because the green line is read as proof. This
# mutates a COPY of the built artifact once per check and asserts the script exits
# non-zero — the checks are exercised against real breakage, not asserted about.
#
# Nothing in the project tree is modified: the copy lives in a temp directory that
# is removed on exit.
#
# Requires a built artifact. Run scripts/build-static.sh first.
#
# Usage: bash tests/scripts/verify-static.negative.sh
# Env:   BASE_PATH   base path the artifact was built with. Default /chindo-date.

set -uo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
ARTIFACT_BASE_PATH="${BASE_PATH:-/chindo-date}"

if [[ ! -d "$REPO/out" ]]; then
  echo "[NEGTEST][ERROR] $REPO/out does not exist. Run scripts/build-static.sh first." >&2
  exit 1
fi

PROBE="$(mktemp -d)"
trap 'rm -rf "$PROBE"' EXIT

# Values the script looks for in the artifact. Set here so the secret check is
# actually exercised rather than skipped, and so the probe does not depend on .env.
export PAYLOAD_SECRET='deadbeefdeadbeefdeadbeefdeadbeef'
export DATABASE_URL='postgres://u:p@localhost:5432/db'
export NEXT_PUBLIC_ALLOW_INDEXING='false'

mkdir -p "$PROBE/scripts"
cp "$REPO/scripts/verify-static.sh" "$PROBE/scripts/"

reset_probe() {
  rm -rf "$PROBE/out"
  cp -r "$REPO/out" "$PROBE/out"
}

# ${1-default}, not ${1:-default}: an empty string is a meaningful value here — it
# means "custom domain, no subpath" — and must not fall back to the default.
run() {
  (cd "$PROBE" && EXPECTED_BASE_PATH="${1-$ARTIFACT_BASE_PATH}" bash scripts/verify-static.sh >/dev/null 2>&1)
  echo $?
}

failed=0

check() {
  local name="$1" want="$2" got="$3"
  if [[ "$got" == "$want" ]]; then
    echo "[NEGTEST][OK] $name (exit $got)"
  else
    echo "[NEGTEST][FAIL] $name — expected exit $want, got $got" >&2
    failed=1
  fi
}

reset_probe
check "an unmodified artifact passes" 0 "$(run)"

reset_probe && rm -f "$PROBE/out/.nojekyll"
check "missing .nojekyll" 1 "$(run)"

# Not index.html: this proves every exported page is scanned, not just the first.
reset_probe && sed -i "s#${ARTIFACT_BASE_PATH}/_next/#/_next/#g" "$PROBE/out/404.html"
check "base path stripped from a non-index page" 1 "$(run)"

reset_probe && find "$PROBE/out/_next/static/chunks" -name '*.js' | head -1 | xargs -r rm -f
check "a referenced chunk is deleted" 1 "$(run)"

reset_probe && sed -i 's#</body>#<p>1.242+ Pendaftar Terverifikasi</p></body>#' "$PROBE/out/index.html"
check "an unconfirmed statistic reaches the page" 1 "$(run)"

reset_probe && sed -i 's#</body>#<script src="https://cdn.tailwindcss.com"></script></body>#' "$PROBE/out/index.html"
check "the Tailwind Play CDN reappears" 1 "$(run)"

# The whole point of anchoring the grep: "Disallow: /admin" is not a site-wide block.
reset_probe && printf 'User-Agent: *\nAllow: /\nDisallow: /admin\n' >"$PROBE/out/robots.txt"
check "robots.txt permits crawling via Disallow: /admin only" 1 "$(run)"

reset_probe && sed -i 's#<meta name="robots" content="noindex[^"]*"/*>##g' "$PROBE/out/index.html"
check "the noindex meta tag is removed" 1 "$(run)"

# Proves the base path is checked against an independent source rather than itself.
reset_probe
check "the expected base path is wrong" 1 "$(run /wrong-repo)"

reset_probe
check "the expected base path is empty" 1 "$(run '')"

reset_probe && sed -i 's#</body>#<a href="http://localhost:3000/x">x</a></body>#' "$PROBE/out/index.html"
check "a localhost URL is baked into the page" 1 "$(run)"

reset_probe && sed -i "s#</body>#<!-- $PAYLOAD_SECRET --></body>#" "$PROBE/out/index.html"
check "a secret value is embedded in the HTML" 1 "$(run)"

reset_probe && mkdir -p "$PROBE/out/kebijakan-privasi" &&
  echo '<html></html>' >"$PROBE/out/kebijakan-privasi/index.html"
check "an unpublished legal page is exported" 1 "$(run)"

reset_probe && mkdir -p "$PROBE/out/api" && echo '{}' >"$PROBE/out/api/x.json"
check "a Payload API route is in the artifact" 1 "$(run)"

reset_probe && rm -f "$PROBE/out/sitemap.xml"
check "sitemap.xml is missing" 1 "$(run)"

echo
if ((failed)); then
  echo "[NEGTEST][FAIL] at least one check in verify-static.sh does not detect its own failure case." >&2
  exit 1
fi
echo "[NEGTEST][DONE] every check detects its failure case."
