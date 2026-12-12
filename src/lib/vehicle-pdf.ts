import 'server-only'

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import sharp from 'sharp'

import { CREDIT_WARNING } from './credit-legal'
import { FORMULA_LABELS, FUEL_LABELS, GEARBOX_LABELS, formatEUR, formatKm } from './format'
import { mediaSrc } from './media'
import { representativeExample } from './representative-example'
import type { Media, Setting, Vehicle } from '@/payload-types'

// Fiche PDF d'une annonce, téléchargeable par les visiteurs : photos, prix, mensualités, caractéristiques,
// équipements, description, mentions de crédit et coordonnées de l'agence. A4, polices standard (pas de fichier à charger).

const NAVY = rgb(13 / 255, 36 / 255, 73 / 255)
const RED = rgb(222 / 255, 29 / 255, 34 / 255)
const GREY = rgb(74 / 255, 84 / 255, 104 / 255)
const LIGHT = rgb(0.95, 0.96, 0.97)
const LINE = rgb(0.86, 0.88, 0.91)

const W = 595.28
const H = 841.89
const M = 40
const CONTENT = W - 2 * M
const FOOTER = 46

/** Entités HTML restées dans des textes importés (« d&#39 », « &quot »), avec ou sans point-virgule. */
const decode = (s: string) => s.replace(/&#39;?/g, '’').replace(/&quot;?/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;?/g, ' ')

/** Texte riche Lexical → lignes (paragraphes, titres, puces). */
function lexicalLines(value: unknown): string[] {
  const out: string[] = []
  const text = (n: { type?: string; text?: string; children?: unknown[] }): string =>
    n.type === 'linebreak' ? '\n' : typeof n.text === 'string' ? n.text : (n.children ?? []).map((c) => text(c as never)).join('')
  const walk = (nodes: unknown[]) => {
    for (const raw of nodes) {
      const n = raw as { type?: string; children?: unknown[]; text?: string }
      if (n.type === 'list') walk(n.children ?? [])
      else if (n.type === 'listitem') out.push(`• ${text(n)}`)
      else if (n.children) out.push(text(n))
    }
  }
  const root = (value as { root?: { children?: unknown[] } } | null)?.root
  if (root?.children) walk(root.children)
  return out.map((l) => l.trim()).filter(Boolean)
}

/** Fichier du site lu en interne : on essaie chaque adresse du serveur (interne d'abord), la première qui répond gagne. */
async function fetchAsset(origins: string[], path: string): Promise<Buffer | null> {
  for (const origin of origins) {
    try {
      const res = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) })
      if (res.ok) return Buffer.from(await res.arrayBuffer())
    } catch {
      // adresse suivante
    }
  }
  console.error('Fiche PDF : fichier introuvable', path)
  return null
}

/** Photo de l'annonce en JPEG (les photos sont en WebP, que le PDF ne lit pas). */
async function loadPhoto(doc: PDFDocument, origins: string[], media: Media | undefined, size: 'large' | 'card'): Promise<PDFImage | null> {
  const src = mediaSrc(media, size) ?? mediaSrc(media)
  const file = src ? await fetchAsset(origins, src) : null
  if (!file) return null
  try {
    const jpg = await sharp(file).resize({ width: 1400, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toBuffer()
    return await doc.embedJpg(jpg)
  } catch (err) {
    console.error('Fiche PDF : photo illisible', src, err)
    return null
  }
}

async function loadLogo(doc: PDFDocument, origins: string[]): Promise<PDFImage | null> {
  const file = await fetchAsset(origins, '/images/logo-lease-auto.png')
  return file ? doc.embedPng(file).catch(() => null) : null
}

/** `origins` : adresses où lire les images du site ; `siteUrl` : adresse publique imprimée en bas de page. */
export async function vehiclePdf(v: Vehicle, settings: Setting, origins: string[], siteUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Fiche ${v.title}`)
  doc.setAuthor(settings.company?.name ?? 'Lease Auto')
  doc.setLanguage('fr-FR')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const charset = new Set(font.getCharacterSet())
  // Les polices standard ne connaissent que l'alphabet latin courant : espaces insécables et symboles rares remplacés.
  const clean = (s: string) =>
    [...decode(s).replace(/[   ]/g, ' ').replace(/₂/g, '2').replace(/[“”«»]/g, '"')]
      .map((c) => (charset.has(c.codePointAt(0)!) ? c : c === '\n' ? c : '?'))
      .join('')

  const photos = (v.gallery ?? []).filter((m): m is Media => typeof m === 'object')
  const [logo, main, ...thumbs] = await Promise.all([
    loadLogo(doc, origins),
    loadPhoto(doc, origins, photos[0], 'large'),
    ...photos.slice(1, 4).map((m) => loadPhoto(doc, origins, m, 'card')),
  ])

  const company = settings.company
  const address = [company?.address, [company?.postalCode, company?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const pages: PDFPage[] = []
  let page!: PDFPage
  let y = 0

  const newPage = () => {
    page = doc.addPage([W, H])
    pages.push(page)
    y = H - M
  }
  const ensure = (h: number) => {
    if (y - h < M + FOOTER) newPage()
  }
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const lines: string[] = []
    for (const para of clean(text).split('\n')) {
      let line = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word
        if (f.widthOfTextAtSize(next, size) <= width || !line) line = next
        else {
          lines.push(line)
          line = word
        }
      }
      lines.push(line)
    }
    return lines
  }
  /** Paragraphe à la position courante, avec saut de page si besoin. */
  const para = (text: string, opts: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) => {
    const { f = font, size = 9.5, color = GREY, x = M, width = CONTENT, gap = 1.35 } = opts
    for (const line of wrap(text, f, size, width)) {
      ensure(size * gap)
      y -= size * gap
      page.drawText(line, { x, y, size, font: f, color })
    }
  }
  const heading = (text: string) => {
    ensure(40)
    y -= 22
    page.drawText(clean(text), { x: M, y, size: 13, font: bold, color: NAVY })
    y -= 6
    page.drawRectangle({ x: M, y, width: 28, height: 2, color: RED })
    y -= 6
  }

  // En-tête : logo, puis « Fiche véhicule » et la référence.
  newPage()
  if (logo) {
    const h = 30
    page.drawImage(logo, { x: M, y: y - h, width: (logo.width / logo.height) * h, height: h })
  }
  const date = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })
  const right = (text: string, yy: number, f: PDFFont, size: number, color = GREY) =>
    page.drawText(clean(text), { x: W - M - f.widthOfTextAtSize(clean(text), size), y: yy, size, font: f, color })
  right('Fiche véhicule', y - 12, bold, 11, NAVY)
  right(`${v.reference ? `Réf. ${v.reference} · ` : ''}le ${date}`, y - 26, font, 8.5)
  y -= 48

  // Titre et résumé.
  para(v.title, { f: bold, size: 17, color: NAVY, gap: 1.25 })
  y -= 4
  para([v.year, formatKm(v.mileage), FUEL_LABELS[v.fuel], GEARBOX_LABELS[v.gearbox], v.color].filter(Boolean).join(' · '), { size: 10 })
  y -= 12

  // Photo principale à gauche, prix et mensualités à droite.
  const photoW = 330
  const photoH = 220
  const top = y
  if (main) {
    const s = Math.min(photoW / main.width, photoH / main.height)
    const w = main.width * s
    const h = main.height * s
    page.drawRectangle({ x: M, y: top - photoH, width: photoW, height: photoH, color: LIGHT })
    page.drawImage(main, { x: M + (photoW - w) / 2, y: top - photoH + (photoH - h) / 2, width: w, height: h })
  }
  const bx = main ? M + photoW + 15 : M
  const bw = W - M - bx
  page.drawRectangle({ x: bx, y: top - photoH, width: bw, height: photoH, color: LIGHT })
  let by = top - 22
  page.drawText('PRIX TTC', { x: bx + 14, y: by, size: 8, font: bold, color: GREY })
  by -= 26
  page.drawText(clean(formatEUR(v.price)), { x: bx + 14, y: by, size: 24, font: bold, color: NAVY })
  const monthlies = (v.monthlies ?? []).filter((m) => m.amount && settings.financing?.[m.formula]?.enabled)
  for (const m of monthlies) {
    by -= 34
    page.drawText(clean(`${FORMULA_LABELS[m.formula]}`), { x: bx + 14, y: by, size: 10, font: bold, color: NAVY })
    const amount = clean(`${formatEUR(m.amount)}/mois*`)
    page.drawText(amount, { x: bx + bw - 14 - bold.widthOfTextAtSize(amount, 12), y: by, size: 12, font: bold, color: RED })
    page.drawText(clean(`${m.months ?? ''} mois${m.deposit ? ` · apport ${formatEUR(m.deposit)}` : ''}`), { x: bx + 14, y: by - 12, size: 8, font, color: GREY })
  }
  page.drawText(clean(`Garantie ${v.warrantyMonths ?? 12} mois`), { x: bx + 14, y: top - photoH + 14, size: 9, font: bold, color: NAVY })
  y = top - photoH

  // Autres photos, en bandeau.
  const more = thumbs.filter((t): t is PDFImage => Boolean(t))
  if (more.length) {
    const gap = 8
    const tw = (CONTENT - gap * 2) / 3
    const th = tw * 0.62
    y -= 8
    more.forEach((t, i) => {
      const s = Math.min(tw / t.width, th / t.height)
      const x = M + i * (tw + gap)
      page.drawRectangle({ x, y: y - th, width: tw, height: th, color: LIGHT })
      page.drawImage(t, { x: x + (tw - t.width * s) / 2, y: y - th + (th - t.height * s) / 2, width: t.width * s, height: t.height * s })
    })
    y -= th
  }

  // Caractéristiques, sur deux colonnes.
  const specs = (
    [
      ['Année', v.year],
      ['Mise en circulation', v.firstRegistration ? new Date(v.firstRegistration).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null],
      ['Kilométrage', formatKm(v.mileage)],
      ['Carburant', FUEL_LABELS[v.fuel]],
      ['Boîte', GEARBOX_LABELS[v.gearbox]],
      ['Puissance', v.powerHp ? `${v.powerHp} ch` : null],
      ['Puissance fiscale', v.fiscalHp ? `${v.fiscalHp} CV` : null],
      ['Portes / places', v.doors || v.seats ? `${v.doors ?? '–'} / ${v.seats ?? '–'}` : null],
      ['Couleur', v.color],
      ['CO2', v.co2 ? `${v.co2} g/km` : null],
      ['Crit’Air', v.critAir],
      ['Référence', v.reference],
    ] as const
  ).filter(([, val]) => val != null && val !== '')
  heading('Caractéristiques')
  const colW = (CONTENT - 20) / 2
  for (let i = 0; i < specs.length; i += 2) {
    ensure(18)
    y -= 16
    for (const [k, [label, val]] of specs.slice(i, i + 2).entries()) {
      const x = M + k * (colW + 20)
      page.drawText(clean(label), { x, y, size: 9, font, color: GREY })
      const t = clean(String(val))
      page.drawText(t, { x: x + colW - bold.widthOfTextAtSize(t, 9.5), y, size: 9.5, font: bold, color: NAVY })
      page.drawLine({ start: { x, y: y - 5 }, end: { x: x + colW, y: y - 5 }, thickness: 0.5, color: LINE })
    }
  }

  // Équipements, sur deux colonnes.
  const equipment = (v.equipment ?? []).map((e) => e.label).filter(Boolean)
  if (equipment.length) {
    heading('Équipements')
    const half = Math.ceil(equipment.length / 2)
    const cols = [equipment.slice(0, half), equipment.slice(half)]
    for (let i = 0; i < half; i++) {
      const rows = cols.map((c) => (c[i] ? wrap(`• ${c[i]}`, font, 8.5, colW) : []))
      const h = Math.max(...rows.map((r) => r.length)) * 11.5
      ensure(h + 2)
      rows.forEach((r, k) => r.forEach((line, j) => page.drawText(line, { x: M + k * (colW + 20), y: y - 11.5 * (j + 1), size: 8.5, font, color: GREY })))
      y -= h
    }
  }

  // Description.
  const description = lexicalLines(v.description)
  if (description.length) {
    heading('Description')
    for (const line of description) {
      para(line, { size: 9 })
      y -= 4
    }
  }

  // Mentions de crédit, dès qu'une mensualité est affichée.
  if (monthlies.length) {
    heading('Financement')
    para(CREDIT_WARNING, { f: bold, size: 9, color: NAVY })
    y -= 3
    for (const f of new Set(monthlies.map((m) => m.formula))) {
      const ex = representativeExample(settings, f)
      if (ex) {
        para(ex, { size: 7.5 })
        y -= 3
      }
    }
    para(
      `* Montants hors assurance facultative, sous réserve d’acceptation du dossier par l’organisme prêteur. Vous disposez d’un délai de rétractation de 14 jours.${company?.orias ? ` ${company.name}, intermédiaire en opérations de banque, ORIAS n° ${company.orias}.` : ''}`,
      { size: 7.5 },
    )
  }

  // Pied de page : coordonnées de l'agence et numéro de page.
  const contact = [company?.name ?? 'Lease Auto', address, company?.phone, company?.email].filter(Boolean).join(' · ')
  const url = `${siteUrl.replace(/\/$/, '')}/vehicule/${v.slug}`
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 26 }, end: { x: W - M, y: M + 26 }, thickness: 0.5, color: LINE })
    p.drawText(clean(contact), { x: M, y: M + 13, size: 8, font: bold, color: NAVY, maxWidth: CONTENT - 40 })
    p.drawText(clean(url), { x: M, y: M + 2, size: 7.5, font, color: GREY })
    const n = `${i + 1} / ${pages.length}`
    p.drawText(n, { x: W - M - font.widthOfTextAtSize(n, 8), y: M + 2, size: 8, font, color: GREY })
  })

  return doc.save()
}
