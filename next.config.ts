import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/*
 * STATIC_EXPORT=true switches the build to a GitHub Pages artifact.
 *
 * This is a proof-of-concept target only. A static export cannot run the Payload
 * admin panel or API — see docs/architecture/decisions/0008-github-pages-static-export.md.
 * The default (unset) build is the normal server build with the CMS intact.
 */
const isStaticExport = process.env.STATIC_EXPORT === 'true'

/**
 * Repo-subpath prefix, e.g. "/chindo-date" for alphasium.github.io/chindo-date.
 * Empty for a custom domain or a server deploy.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
    // No server means no on-demand image optimisation endpoint.
    ...(isStaticExport ? { unoptimized: true } : {}),
  },
  ...(isStaticExport
    ? {
        output: 'export' as const,
        basePath,
        assetPrefix: basePath || undefined,
        // Emits /page/index.html rather than /page.html, which is what a plain
        // static file host resolves correctly without rewrite rules.
        trailingSlash: true,
      }
    : {}),
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
