// Lecture d'une fiche véhicule au format Word (.docx) de l'agence : titre avec prix, lignes « Libellé : valeur »,
// phrase de financement, puis « Équipements & options ». Rien n'est enregistré ici : le résultat pré-remplit
// le formulaire de la console, que l'utilisateur relit avant d'enregistrer.
import { inflateRawSync } from 'node:zlib'

import type { Vehicle } from '@/payload-types'

export type VehicleDoc = {
  title?: string
  price?: number
  mileage?: number
  year?: number
  firstRegistration?: string
  fiscalHp?: number
  powerHp?: number
  doors?: number
  co2?: number
  color?: string
  fuel?: Vehicle['fuel']
  gearbox?: Vehicle['gearbox']
  monthly?: { amount: number; months: number | null; deposit: number | null }
  equipment: string[]
  description: string
  /** Points à vérifier par l'utilisateur : valeurs contradictoires, rubriques du modèle de fiche non retrouvées. */
  warnings: string[]
}

/** Contenu d'un fichier d'une archive ZIP (un .docx en est une). */
function unzipEntry(buf: Buffer, name: string): Buffer | null {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (eocd < 0) return null
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  for (let i = 0; i < count && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    if (buf.toString('utf8', p + 46, p + 46 + nameLen) === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const data = buf.subarray(start, start + size)
      return method === 0 ? data : method === 8 ? inflateRawSync(data) : null
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** Texte d'un .docx, une ligne par paragraphe. `null` si le fichier n'est pas un document Word lisible. */
export function docxLines(file: Buffer): string[] | null {
  let xml: string | undefined
  try {
    xml = unzipEntry(file, 'word/document.xml')?.toString('utf8')
  } catch {
    return null
  }
  if (!xml) return null
  return xml
    .split(/<\/w:p>/)
    .map((p) =>
      p
        .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
        .replace(/<w:tab\b[^>]*\/>/g, ' ')
        .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e]),
    )
    .flatMap((p) => p.split('\n'))
    .map((l) => l.replace(/[\s  ]+/g, ' ').trim())
    .filter(Boolean)
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
const int = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/[^\d]/g, ''))
  return s && Number.isFinite(n) && n > 0 ? n : undefined
}
const AMOUNT = String.raw`(\d[\d ]*)\s*€`

const FUELS: [RegExp, Vehicle['fuel']][] = [
  [/rechargeable|plug/, 'hybride-rechargeable'],
  [/hybride/, 'hybride'],
  [/electri/, 'electrique'],
  [/diesel|gazole/, 'diesel'],
  [/gpl/, 'gpl'],
  [/essence/, 'essence'],
]
// Intertitres de la liste d'équipements, coordonnées de l'agence : ni équipement ni description.
const HEADING = /^(exterieur( et chassis)?|interieur|securite|autres?|confort|multimedia|equipements? ?(&|et) ?options?)\s*:?$/
const FOOTER = /^(lease auto|- ?par telephone|- ?a visiter|- ?ouvert|\d{1,3} (boulevard|bd|avenue|rue) )/

/** Titre coupé sur deux lignes (fréquent dans un PDF) : « … 25 990€ TTC ou » puis « 465€/MOIS », ou le prix seul à la ligne. */
function joinTitle(lines: string[]): string[] {
  const out = [...lines]
  for (let i = 0; i < 2 && out.length > 1; i++) {
    const next = out[1]
    const titleWithoutPrice = !/\d\s*€/.test(out[0]) && /^[^:]{0,80}$/.test(next) && /^(\d[\d ]*\s*€|[-–]\s*\d)/.test(next)
    const priceTail = /^(\d[\d ]*\s*€\s*\/\s*mois|ttc\b|ou\b)/i.test(next) && /€/.test(out[0])
    if (!titleWithoutPrice && !priceTail) break
    out.splice(0, 2, `${out[0]} ${next}`)
  }
  return out
}

export function parseVehicleLines(lines: string[]): VehicleDoc {
  lines = joinTitle(lines)
  const doc: VehicleDoc = { equipment: [], description: '', warnings: [] }
  let titleMonthly: number | undefined
  const text: string[] = []
  let inEquipment = false

  lines.forEach((line, i) => {
    const p = plain(line)
    if (i === 0) {
      // « MARQUE MODÈLE VERSION - 36 990€ ou 658€/MOIS » : le titre s'arrête au prix.
      const at = line.search(new RegExp(String.raw`\s*[-–]?\s*\d[\d ]*\s*€`))
      doc.title = (at > 0 ? line.slice(0, at) : line).replace(/[\s–-]+$/, '').trim()
      if (at > 0) doc.price = int(line.slice(at).match(new RegExp(AMOUNT))?.[1])
      titleMonthly = int(plain(line).match(new RegExp(String.raw`${AMOUNT} ?/ ?mois`))?.[1])
      doc.powerHp = int(line.match(/(\d{2,4})\s*ch\b/i)?.[1])
      doc.doors = int(line.match(/\b([2-5])\s*p\b/i)?.[1])
      return
    }
    if (FOOTER.test(p)) return
    if (/^equipements? ?(&|et) ?options?/.test(p)) return void (inEquipment = true)
    if (/^reprise possible/.test(p)) inEquipment = false
    if (inEquipment || (HEADING.test(p) && !doc.description)) {
      if (!HEADING.test(p)) doc.equipment.push(line)
      else inEquipment = true
      return
    }

    const kv = line.match(/^([^:]{3,30}?)\s*:\s*(.+)$/)
    const key = kv ? plain(kv[1]) : ''
    const value = kv?.[2] ?? ''
    if (key.startsWith('kilometrage')) return void (doc.mileage = int(value))
    if (key.startsWith('annee') || key.startsWith('mise en circulation')) {
      const d = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
      if (d) doc.firstRegistration = `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`
      doc.year = int(value.match(/\d{4}/)?.[0])
      return
    }
    if (key.startsWith('puissance fiscale')) return void (doc.fiscalHp = int(value))
    if (key.startsWith('emission')) return void (doc.co2 = int(value.match(/\d+/)?.[0]))
    if (key.startsWith('carburant') || key.startsWith('energie')) return void (doc.fuel = FUELS.find(([re]) => re.test(plain(value)))?.[1])
    if (key.startsWith('couleur')) return void (doc.color = value.slice(0, 40))
    if (key.startsWith('boite')) return void (doc.gearbox = /auto|dsg|tronic|edc|eat/.test(plain(value)) ? 'automatique' : /manu/.test(plain(value)) ? 'manuelle' : undefined)

    // Phrase de financement : mensualité, durée et apport. Elle reste aussi dans la description.
    const amount = int(p.match(new RegExp(String.raw`mensualite de ${AMOUNT}`))?.[1])
    if (amount && !doc.monthly) {
      doc.monthly = { amount, months: int(p.match(/sur (\d{1,3}) mois/)?.[1]) ?? null, deposit: int(p.match(new RegExp(String.raw`apport de ${AMOUNT}`))?.[1]) ?? null }
    }
    const price = int(p.match(new RegExp(String.raw`(?:prix(?: d.achat)? ?:|\bou) ?${AMOUNT} ?ttc`))?.[1])
    if (price) doc.price = price
    text.push(line)
  })

  doc.description = text.join('\n\n')
  // La mensualité du titre fait foi ; si la phrase de financement en donne une autre, on le signale.
  if (titleMonthly && doc.monthly && doc.monthly.amount !== titleMonthly) {
    doc.warnings.push(`La fiche indique deux mensualités différentes : ${titleMonthly} € dans le titre et ${doc.monthly.amount} € dans le texte. Celle du titre a été retenue : vérifiez-la.`)
    doc.monthly.amount = titleMonthly
  } else if (titleMonthly && !doc.monthly) doc.monthly = { amount: titleMonthly, months: null, deposit: null }
  // Rubriques du modèle de fiche non retrouvées : le document ne suit sans doute pas le gabarit.
  const missing = (
    [
      ['le prix', doc.price],
      ['le kilométrage', doc.mileage],
      ['l’année', doc.year],
      ['le carburant', doc.fuel],
      ['la boîte de vitesses', doc.gearbox],
      ['la mensualité', doc.monthly],
      ['les équipements', doc.equipment.length],
    ] as const
  )
    .filter(([, found]) => !found)
    .map(([name]) => name)
  if (missing.length) doc.warnings.unshift(`Non retrouvé dans ce document : ${missing.join(', ')}. Il ne suit pas tout à fait le modèle de fiche : complétez ces champs à la main, ou corrigez le document et réimportez-le.`)
  return doc
}

/** Marque et modèle reconnus dans le titre : la marque en tête du titre, puis le nom de modèle le plus long qui y figure. */
export function matchBrandModel<B extends { id: number; name: string }, M extends { id: number; name: string; brand: number }>(title: string, brands: B[], models: M[]) {
  const t = ` ${plain(title).replace(/[^a-z0-9]+/g, ' ')} `
  const norm = (s: string) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()} `
  const brand = brands.filter((b) => t.startsWith(norm(b.name))).sort((a, b) => b.name.length - a.name.length)[0]
  if (!brand) return { brand: null, model: null }
  const model = models.filter((m) => m.brand === brand.id && t.includes(norm(m.name))).sort((a, b) => b.name.length - a.name.length)[0]
  return { brand: brand.id, model: model?.id ?? null }
}
