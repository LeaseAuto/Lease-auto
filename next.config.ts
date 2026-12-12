import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

// Construction sur Clever Cloud (ou LOW_MEMORY_BUILD=1) : machine modeste, on économise la mémoire.
// Un seul processus de compilation, sans vérification des types ni ESLint (toujours faits sur Vercel et en local).
const lowMemoryBuild = Boolean(process.env.CC_APP_ID) || process.env.LOW_MEMORY_BUILD === '1'

const nextConfig: NextConfig = {
  // Auth0 est chargé à l'exécution. Le bundler sinon recompile tout le site à chaque URL
  // (require dynamique dans le SDK, compilation de 15 à 20 s).
  serverExternalPackages: ['@auth0/nextjs-auth0', 'jose'],
  images: {
    localPatterns: [{ pathname: '/api/media/file/**' }, { pathname: '/images/**' }],
    formats: ['image/avif', 'image/webp'],
  },
  // Justificatifs et photos envoyés par les formulaires (compressés côté navigateur, 4 Mo max).
  experimental: {
    serverActions: { bodySizeLimit: '5mb' },
    webpackMemoryOptimizations: true,
    webpackBuildWorker: !lowMemoryBuild,
    serverSourceMaps: false,
    ...(lowMemoryBuild ? { cpus: 1 } : {}),
  },
  typescript: { ignoreBuildErrors: lowMemoryBuild },
  eslint: { ignoreDuringBuilds: lowMemoryBuild },
  // SEO : adresses de l'ancien site lease-auto.fr (application React) vers leurs équivalents, en permanent.
  // Les autres anciennes adresses se règlent dans l'admin (Réglages → Redirections).
  async redirects() {
    return [
      { source: '/vehicles', destination: '/vehicules', permanent: true },
      { source: '/vehicles/:slug', destination: '/vehicules', permanent: true },
      { source: '/devis', destination: '/demande', permanent: true },
      { source: '/dossier/mon-dossier', destination: '/mon-espace', permanent: true },
      { source: '/dossier', destination: '/demande', permanent: true },
      { source: '/dossier/:path*', destination: '/demande', permanent: true },
      { source: '/services', destination: '/financement/loa', permanent: true },
      { source: '/reservation', destination: '/rendez-vous', permanent: true },
      { source: '/booking', destination: '/rendez-vous', permanent: true },
      { source: '/politique-de-confidentialite', destination: '/confidentialite', permanent: true },
      // Ancienne adresse de la marque, avec une faute de frappe.
      { source: '/vehicules/wolkswagen', destination: '/vehicules/volkswagen', permanent: true },
      { source: '/vehicules/wolkswagen/:path*', destination: '/vehicules/volkswagen/:path*', permanent: true },
    ]
  },
  // En-têtes de sécurité, sur toutes les réponses.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
    ]
  },
  productionBrowserSourceMaps: false,
  webpack: (webpackConfig, { dev }) => {
    // Petite machine : pas de cache disque webpack (il double la mémoire utilisée), pas de cartes de source.
    if (lowMemoryBuild && !dev) {
      webpackConfig.cache = Object.freeze({ type: 'memory' })
      webpackConfig.devtool = false
    }
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    webpackConfig.ignoreWarnings = [
      ...(webpackConfig.ignoreWarnings ?? []),
      { module: /jose|@auth0[\\/]nextjs-auth0/, message: /Critical dependency/ },
    ]

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
