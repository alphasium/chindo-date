import type { CollectionConfig } from 'payload'

/**
 * Uploaded files.
 *
 * WHERE THE FILES GO
 *
 * Payload writes them to a directory on the local filesystem — `MEDIA_DIR`, defaulting
 * to `media/` at the repository root (gitignored). That is correct for local development
 * and for a VPS with a persistent volume mounted at that path.
 *
 * It is NOT correct for a serverless host, where the filesystem is recreated on every
 * deploy and uploads silently disappear. Moving to object storage is a plugin, not a
 * change here: add `@payloadcms/storage-s3` to the `plugins` array in payload.config.ts
 * pointed at this collection. Nothing in this file or in any component changes.
 *
 * That package is deliberately not installed yet — it cannot be configured or tested
 * without a bucket, and no host has been chosen. See ADR-0009.
 */
export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
  ],
  upload: {
    // Env-driven so the deploy target chooses the path (a mounted volume, usually)
    // instead of inheriting the repository layout. Payload's own default is
    // `<config dir>/media`; naming it explicitly keeps the two from drifting.
    staticDir: process.env.MEDIA_DIR || 'media',
  },
}
