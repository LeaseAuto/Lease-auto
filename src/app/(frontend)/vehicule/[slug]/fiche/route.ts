import { getSettings, payloadClient, visibleVehiclesWhere } from '@/lib/payload'
import { vehiclePdf } from '@/lib/vehicle-pdf'

/** Fiche PDF d'une annonce en ligne : /vehicule/<slug>/fiche */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const payload = await payloadClient()
  const where = await visibleVehiclesWhere()
  const { docs } = await payload.find({ collection: 'vehicles', where: { and: [...where.and, { slug: { equals: slug } }] }, limit: 1, depth: 1 })
  const v = docs[0]
  if (!v) return new Response('Annonce introuvable.', { status: 404 })

  const origin = new URL(req.url).origin
  const pdf = await vehiclePdf(v, await getSettings(), origin, process.env.NEXT_PUBLIC_SERVER_URL || origin)
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="fiche-${v.slug}.pdf"`,
      'Cache-Control': 'public, max-age=0, s-maxage=300',
      'X-Robots-Tag': 'noindex',
    },
  })
}
