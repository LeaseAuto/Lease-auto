// Copie des fichiers rangés dans la base (table stored_files) vers le Cellar de Clever Cloud.
// Usage : DATABASE_URL=<base source> pnpm payload run src/scripts/files-to-cellar.ts   (accès CELLAR_ADDON_* requis)
// Relançable : un fichier déjà présent avec la même taille est sauté. La table stored_files n'est pas modifiée.
import { CreateBucketCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getPayload } from 'payload'

import config from '@payload-config'
import { CELLAR_BUCKETS, cellarConfig } from '@/lib/cellar'

if (!cellarConfig) {
  console.error('Accès au Cellar manquants (CELLAR_ADDON_HOST, CELLAR_ADDON_KEY_ID, CELLAR_ADDON_KEY_SECRET).')
  process.exit(1)
}
const s3 = new S3Client(cellarConfig)
const payload = await getPayload({ config })
const pool = (payload.db as unknown as { pool: { query: (q: string, v?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> } }).pool

const bucketOf = (collection: string) => (collection === 'documents' ? CELLAR_BUCKETS.documents : collection === 'media' ? CELLAR_BUCKETS.media : null)

for (const bucket of Object.values(CELLAR_BUCKETS)) {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }))
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }))
    console.log(`Bucket créé : ${bucket}`)
  }
}

const { rows: list } = await pool.query('select collection, filename, size from stored_files order by collection, filename')
let sent = 0
let skipped = 0
for (const f of list as { collection: string; filename: string; size: number }[]) {
  const Bucket = bucketOf(f.collection)
  if (!Bucket) {
    console.log(`  ? collection inconnue, ignoré : ${f.collection}/${f.filename}`)
    continue
  }
  const head = await s3.send(new HeadObjectCommand({ Bucket, Key: f.filename })).catch(() => null)
  if (head && head.ContentLength === Number(f.size)) {
    skipped++
    continue
  }
  const { rows } = await pool.query('select mime_type, data from stored_files where collection = $1 and filename = $2', [f.collection, f.filename])
  const row = rows[0] as { mime_type: string; data: Buffer }
  await s3.send(new PutObjectCommand({ Bucket, Key: f.filename, Body: row.data, ContentType: row.mime_type }))
  sent++
  if (sent % 100 === 0) console.log(`  … ${sent} envoyés`)
}
console.log(`Envoyés : ${sent}, déjà présents : ${skipped}, total en base : ${list.length}`)

// Contrôle : chaque fichier de la base est dans son bucket, avec la même taille.
const inBucket = new Map<string, number>()
for (const Bucket of Object.values(CELLAR_BUCKETS)) {
  let ContinuationToken: string | undefined
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken }))
    for (const o of page.Contents ?? []) inBucket.set(`${Bucket}/${o.Key}`, o.Size ?? -1)
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (ContinuationToken)
}
const missing = (list as { collection: string; filename: string; size: number }[]).filter((f) => inBucket.get(`${bucketOf(f.collection)}/${f.filename}`) !== Number(f.size))
console.log(missing.length ? `✗ ${missing.length} fichier(s) absents ou de taille différente : ${missing.slice(0, 5).map((f) => f.filename).join(', ')}` : `✓ les ${list.length} fichiers sont dans le Cellar, tailles identiques`)
process.exit(missing.length ? 1 : 0)
