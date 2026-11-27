import type { S3ClientConfig } from '@aws-sdk/client-s3'

/**
 * Cellar (stockage S3 de Clever Cloud) : actif dès que les accès CELLAR_ADDON_* sont présents
 * (variables ajoutées automatiquement quand le Cellar est relié à l'application).
 */
export const cellarConfig: S3ClientConfig | null =
  process.env.CELLAR_ADDON_HOST && process.env.CELLAR_ADDON_KEY_ID && process.env.CELLAR_ADDON_KEY_SECRET
    ? {
        endpoint: `https://${process.env.CELLAR_ADDON_HOST}`,
        region: 'us-east-1',
        forcePathStyle: true,
        credentials: { accessKeyId: process.env.CELLAR_ADDON_KEY_ID, secretAccessKey: process.env.CELLAR_ADDON_KEY_SECRET },
      }
    : null

/** Photos et justificatifs dans deux buckets : un même nom de fichier dans les deux ne s'écrase jamais. */
export const CELLAR_BUCKETS = {
  media: process.env.CELLAR_BUCKET_MEDIA || 'leasecelar',
  documents: process.env.CELLAR_BUCKET_DOCUMENTS || 'leasecelar-justificatifs',
} as const
