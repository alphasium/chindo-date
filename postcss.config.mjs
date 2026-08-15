// Tailwind v4 via the PostCSS build step.
//
// Deliberately NOT the Play CDN that reference/chindo-date-visual.html loads —
// Tailwind's docs state it "is designed for development purposes only, and is not
// intended for production". This plugin is a no-op for stylesheets that do not
// `@import "tailwindcss"`, so the Payload admin SCSS is unaffected.
//
// The CDN hostname is deliberately not written out anywhere in src/ or in config,
// so `grep -r <that host> .next/` stays a meaningful regression check that the
// mockup's CDN script never creeps back in.
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
}

export default config
