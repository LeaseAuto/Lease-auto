import { getSettings, payloadClient, visibleVehiclesWhere } from '@/lib/payload'
import { vehiclePdf } from '@/lib/vehicle-pdf'

/** Petite page HTML lisible quand la fiche ne peut pas être fournie (au lieu d'une page blanche). */
function message(status: number, title: string, text: string, back: string, backLabel: string) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | Lease Auto</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#f6f7fb;color:#0b1f3a"><main style="max-width:520px;margin:12vh auto;padding:24px;text-align:center">
<p style="font-weight:800;color:#d6202c;text-transform:uppercase;font-size:13px">Lease Auto</p><h1 style="font-size:24px">${title}</h1><p style="color:#4b5568;line-height:1.5">${text}</p>
<p style="margin-top:24px"><a href="${back}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#d6202c;color:#fff;font-weight:700;text-decoration:none">${backLabel}</a></p></main></body></html>`
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

/** Fiche PDF d'une annonce en ligne : /vehicule/<slug>/fiche */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    return await build(req, slug)
  } catch (err) {
    console.error('Fiche PDF : échec', slug, err)
    return message(500, 'Fiche indisponible pour le moment', 'La fiche PDF de ce véhicule n’a pas pu être préparée. Réessayez dans un instant, ou consultez l’annonce en ligne.', `/vehicule/${encodeURIComponent(slug)}`, 'Revenir à l’annonce')
  }
}

async function build(req: Request, slug: string) {
  const payload = await payloadClient()
  const where = await visibleVehiclesWhere()
  const { docs } = await payload.find({ collection: 'vehicles', where: { and: [...where.and, { slug: { equals: slug } }] }, limit: 1, depth: 1 })
  const v = docs[0]
  if (!v) return message(404, 'Annonce introuvable', 'Ce véhicule n’est plus en vente, ou l’adresse a changé.', '/vehicules', 'Voir les véhicules')

  // Images lues sur le serveur lui-même : adresse interne (Clever Cloud), puis celle de la requête, puis l'adresse publique.
  const origin = new URL(req.url).origin
  const site = process.env.NEXT_PUBLIC_SERVER_URL || origin
  const origins = [...new Set([process.env.PORT ? `http://127.0.0.1:${process.env.PORT}` : null, origin, site].filter((o): o is string => Boolean(o)))]
  const pdf = await vehiclePdf(v, await getSettings(), origins, site)
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="fiche-${v.slug}.pdf"`,
      'Cache-Control': 'public, max-age=0, s-maxage=300',
      'X-Robots-Tag': 'noindex',
    },
  })
}
