#!/usr/bin/env bash
#
# Verify the static-export artifact in out/ before it is published.
#
# WHY THIS EXISTS
#
# Every check here corresponds to a way a GitHub Pages deploy fails *silently* —
# the build goes green, the page loads, and something is wrong that nobody sees
# until the client does:
#
#   - assets not prefixed with the repo base path  -> unstyled page, no JS
#   - a missing .nojekyll                          -> _next/ dropped, same result
#   - a referenced chunk absent from out/          -> 404s only in the console
#   - a content guard lost in the export           -> unconfirmed content goes public
#   - indexing left on                             -> a PoC outranks the real site
#   - a localhost URL baked into canonical/OG      -> shared links point at nothing
#   - a secret embedded in the HTML                -> published to a public repo
#
# The base path is deliberately NOT taken from the variable that built the artifact.
# Comparing a build against its own input proves nothing: both would be wrong
# together. EXPECTED_BASE_PATH must be supplied from an independent source (in CI,
# the repository name) and is additionally cross-checked against the site URL baked
# into sitemap.xml.
#
# Usage:  bash scripts/verify-static.sh
# Env:    EXPECTED_BASE_PATH   REQUIRED. "/chindo-date" for a project Pages site,
#                              or the empty string for a custom domain — pass it
#                              explicitly as EXPECTED_BASE_PATH= to mean "none".

set -euo pipefail

cd "$(dirname "$0")/.."

OUT_DIR='out'
MAX_EXAMPLES=5

# Load .env the same way scripts/build-static.sh does, so the two scripts never
# disagree about a flag. Values already in the environment win.
if [[ -f .env ]]; then
  while IFS= read -r line; do
    key="${line%%=*}"
    [[ -n "${!key:-}" ]] || export "$line"
  done < <(grep -E '^[A-Z_][A-Z0-9_]*=' .env)
fi

if [[ -z "${EXPECTED_BASE_PATH+x}" ]]; then
  echo "[VERIFY][ERROR] EXPECTED_BASE_PATH is not set." >&2
  echo "[VERIFY][ERROR] Set it from a source independent of the build, e.g. the" >&2
  echo "[VERIFY][ERROR] repository name. Use EXPECTED_BASE_PATH= for a custom domain." >&2
  exit 1
fi

BASE_PATH="${EXPECTED_BASE_PATH%/}"
ALLOW_INDEXING="${NEXT_PUBLIC_ALLOW_INDEXING-}"

failures=0

fail() {
  echo "[VERIFY][ERROR] $*" >&2
  failures=$((failures + 1))
}

pass() {
  echo "[VERIFY][OK] $*"
}

if [[ ! -d "$OUT_DIR" ]]; then
  echo "[VERIFY][ERROR] $OUT_DIR does not exist. Run scripts/build-static.sh first." >&2
  exit 1
fi

mapfile -t html_files < <(find "$OUT_DIR" -type f -name '*.html' | sort)

echo "[VERIFY] Artifact: $OUT_DIR (${#html_files[@]} HTML files)"
echo "[VERIFY] Expected base path: '${BASE_PATH:-<none>}'"
echo "[VERIFY] Indexing allowed:   '${ALLOW_INDEXING:-<unset, treated as false>}'"

# --- Structure ---------------------------------------------------------------

index="$OUT_DIR/index.html"

if [[ ! -f "$index" ]]; then
  fail "$index is missing — the landing page did not export."
else
  bytes=$(wc -c <"$index")
  # A real render of this page is tens of kilobytes. Anything tiny means the
  # export produced a shell (error page, empty CMS) rather than the site.
  if ((bytes < 10000)); then
    fail "$index is only ${bytes} bytes — that is a stub, not the landing page."
  else
    pass "index.html present (${bytes} bytes)"
  fi
fi

if [[ ! -f "$OUT_DIR/.nojekyll" ]]; then
  fail ".nojekyll is missing. Jekyll would drop _next/ and serve an unstyled page."
else
  pass ".nojekyll present"
fi

for required in robots.txt sitemap.xml; do
  if [[ ! -f "$OUT_DIR/$required" ]]; then
    fail "$required is missing from the artifact."
  else
    pass "$required present"
  fi
done

# The server-only routes must not appear in a static artifact at all.
forbidden_found=0
for forbidden in admin api; do
  if [[ -e "$OUT_DIR/$forbidden" ]]; then
    fail "$OUT_DIR/$forbidden exists. Payload routes cannot run on Pages and must be excluded."
    forbidden_found=1
  fi
done
((forbidden_found == 0)) && pass "no Payload admin/API routes in the artifact"

# --- Base path, cross-checked against the site URL ---------------------------
#
# sitemap.xml carries the absolute site URL, which comes from NEXT_PUBLIC_SITE_URL —
# a different variable from the one that set basePath. If those two disagree, the
# deploy is misconfigured even though each half looks self-consistent.

if [[ -f "$OUT_DIR/sitemap.xml" ]]; then
  loc="$(grep -oE '<loc>[^<]+</loc>' "$OUT_DIR/sitemap.xml" | head -1 | sed -E 's#</?loc>##g' || true)"
  if [[ -z "$loc" ]]; then
    fail "sitemap.xml contains no <loc> — nothing to cross-check the base path against."
  else
    # Strip scheme and authority to leave the path, then strip the trailing slash.
    loc_path="/${loc#*://*/}"
    [[ "$loc_path" == "/$loc" ]] && loc_path='/' # no path component at all
    loc_path="${loc_path%/}"
    if [[ "$loc_path" != "$BASE_PATH" ]]; then
      fail "base path mismatch: expected '${BASE_PATH:-<none>}' but sitemap.xml says" \
        "'${loc_path:-<none>}' (from $loc). NEXT_PUBLIC_BASE_PATH and NEXT_PUBLIC_SITE_URL disagree."
    else
      pass "base path agrees with the site URL in sitemap.xml ($loc)"
    fi
  fi
fi

# --- Asset resolution --------------------------------------------------------
#
# The single most common Pages failure: assets emitted at /_next/... while the site
# is served from /<repo>/. Checked across EVERY exported page, not just the landing
# page, and across escaped references inside the RSC payload as well as plain
# href/src attributes.

total_refs=0
bad_prefix=0
missing=0
bad_examples=()
missing_examples=()

for page in "${html_files[@]}"; do
  mapfile -t refs < <(grep -oE "[^\"'\\\\ ()<>]*/_next/[^\"'\\\\ ()<>]*" "$page" | sort -u || true)
  if ((${#refs[@]} == 0)); then
    fail "$page references no _next assets — that page did not render its scripts or styles."
    continue
  fi
  for ref in "${refs[@]}"; do
    total_refs=$((total_refs + 1))
    if [[ "$ref" != "${BASE_PATH}/_next/"* ]]; then
      bad_prefix=$((bad_prefix + 1))
      ((${#bad_examples[@]} < MAX_EXAMPLES)) && bad_examples+=("$page: $ref")
      continue
    fi
    rel="${ref#"$BASE_PATH"}"
    rel="${rel%%\?*}" # drop any query string
    rel="${rel%%#*}"  # drop any fragment
    if [[ ! -f "$OUT_DIR$rel" ]]; then
      missing=$((missing + 1))
      ((${#missing_examples[@]} < MAX_EXAMPLES)) && missing_examples+=("$page: $rel")
    fi
  done
done

if ((bad_prefix > 0)); then
  fail "$bad_prefix asset reference(s) do not start with '${BASE_PATH}/_next/'. Examples:"
  printf '            %s\n' "${bad_examples[@]}" >&2
fi
if ((missing > 0)); then
  fail "$missing referenced asset(s) are not present in the artifact. Examples:"
  printf '            %s\n' "${missing_examples[@]}" >&2
fi
if ((bad_prefix == 0 && missing == 0 && total_refs > 0)); then
  pass "$total_refs asset references across ${#html_files[@]} pages: all prefixed correctly and present on disk"
fi

# --- Absolute URLs -----------------------------------------------------------
#
# A localhost URL in canonical/OpenGraph/sitemap means NEXT_PUBLIC_SITE_URL was not
# set for the build. The page still renders, so nothing else catches it.

if grep -rqs 'localhost:' "$OUT_DIR"; then
  fail "the artifact contains localhost URLs. NEXT_PUBLIC_SITE_URL was not set for the build."
  grep -rnos 'http://localhost:[0-9]*[^"'"'"' <]*' "$OUT_DIR" | head -"$MAX_EXAMPLES" >&2 || true
else
  pass "no localhost URLs in the artifact"
fi

# --- Regression checks -------------------------------------------------------

# The reference mockup loads Tailwind from a CDN, which Tailwind's own docs say
# is development-only. It must never reappear in a build.
if grep -rqs 'cdn\.tailwindcss\.com' "$OUT_DIR"; then
  fail "the Tailwind Play CDN appears in the artifact. It is not for production."
else
  pass "no Tailwind Play CDN in the artifact"
fi

# Secrets. A static artifact is served from a public host; anything embedded in it
# is public. NEXT_PUBLIC_* is intentionally public and excluded. Which variables
# were actually checked is reported, because "no secrets found" while checking
# nothing is a false assurance.
checked_secrets=()
skipped_secrets=()
for var in PAYLOAD_SECRET DATABASE_URL POSTGRES_PASSWORD SEED_ADMIN_PASSWORD; do
  value="${!var-}"
  if [[ -z "$value" ]]; then
    skipped_secrets+=("$var")
    continue
  fi
  checked_secrets+=("$var")
  if grep -rqsF -- "$value" "$OUT_DIR"; then
    fail "the value of $var appears in the artifact. Do not publish this."
  fi
done
if ((${#checked_secrets[@]} > 0)); then
  pass "checked for embedded values of: ${checked_secrets[*]}"
fi
if ((${#skipped_secrets[@]} > 0)); then
  echo "[VERIFY][WARN] not set in this environment, so not checked: ${skipped_secrets[*]}"
fi

# --- Content guards ----------------------------------------------------------
#
# These mirror tests/e2e/frontend.e2e.spec.ts. They are repeated here because the
# e2e suite runs against a server build; nothing else proves the guards survived the
# static export, which is the artifact that actually reaches the public.

guard_failures=0
guard() {
  local needle="$1" why="$2"
  if grep -rqsF -- "$needle" "$OUT_DIR"; then
    fail "content guard broken — '$needle' is published. $why"
    guard_failures=$((guard_failures + 1))
  fi
}

guard '1.242+' 'Headline statistics do not publish until they are marked confirmed.'
guard 'Pendaftar Terverifikasi' 'Headline statistics do not publish until they are marked confirmed.'
guard 'bersiap menikah tahun depan' 'Testimonials do not publish without recorded consent.'
guard 'Kisah dari Member Kami' 'The stories section stays hidden until a story is consented and published.'
((guard_failures == 0)) && pass "unconfirmed statistics and unconsented testimonials are absent"

# Unpublished legal pages must not be exported, and nothing may link to them.
legal_failures=0
for slug in kebijakan-privasi syarat-ketentuan pedoman-komunitas; do
  if [[ -e "$OUT_DIR/$slug" ]]; then
    fail "legal page /$slug was exported, but it holds placeholder text, not legal text."
    legal_failures=$((legal_failures + 1))
  fi
  if grep -rqsF "/$slug" "$OUT_DIR"; then
    fail "something links to /$slug, which is not published."
    legal_failures=$((legal_failures + 1))
  fi
done
((legal_failures == 0)) && pass "no unpublished legal pages exported or linked"

# --- Indexing ----------------------------------------------------------------
#
# robots.txt is only honoured at the top level of an authority (RFC 9309 §2.3), and
# a project Pages site is served from a subpath — so the robots meta tag is the
# control that actually applies. Both are checked; the meta tag is the one that
# would fail a real deploy.

meta_failures=0
if ((${#html_files[@]} == 0)); then
  fail "no HTML files in the artifact — nothing to check for a robots meta tag."
else
  for page in "${html_files[@]}"; do
    if [[ "$ALLOW_INDEXING" == 'true' ]]; then
      if grep -qsE '<meta name="robots" content="[^"]*noindex' "$page"; then
        fail "$page carries a noindex meta tag, but indexing is enabled."
        meta_failures=$((meta_failures + 1))
      fi
    else
      if ! grep -qsE '<meta name="robots" content="[^"]*noindex' "$page"; then
        fail "$page has no noindex meta tag. robots.txt does not apply at a subpath," \
          "so this page would be indexable."
        meta_failures=$((meta_failures + 1))
      fi
    fi
  done
  if ((meta_failures == 0)); then
    if [[ "$ALLOW_INDEXING" == 'true' ]]; then
      pass "no page carries noindex, as configured"
    else
      pass "all ${#html_files[@]} pages carry a noindex robots meta tag"
    fi
  fi
fi

if [[ -f "$OUT_DIR/robots.txt" ]]; then
  robots_failures=0
  if [[ "$ALLOW_INDEXING" == 'true' ]]; then
    grep -qE '^[[:space:]]*Allow:[[:space:]]*/[[:space:]]*$' "$OUT_DIR/robots.txt" || {
      fail "NEXT_PUBLIC_ALLOW_INDEXING=true but robots.txt has no site-wide Allow rule."
      robots_failures=1
    }
  else
    # Anchored: an unanchored match would also accept "Disallow: /admin", which
    # permits crawling everything else.
    grep -qE '^[[:space:]]*Disallow:[[:space:]]*/[[:space:]]*$' "$OUT_DIR/robots.txt" || {
      fail "robots.txt has no site-wide 'Disallow: /' rule."
      robots_failures=1
    }
    if grep -qE '^[[:space:]]*Allow:' "$OUT_DIR/robots.txt"; then
      fail "robots.txt contains an Allow rule while indexing is disabled."
      robots_failures=1
    fi
  fi
  ((robots_failures == 0)) && pass "robots.txt matches the indexing setting"
fi

# --- Result ------------------------------------------------------------------

if ((failures > 0)); then
  echo "[VERIFY][FAIL] $failures check(s) failed. Not fit to publish." >&2
  exit 1
fi

echo "[VERIFY][DONE] All checks passed."
