import 'server-only'

import { getDocumentProxy } from 'unpdf'

type Item = { str: string; x: number; y: number; w: number }

/**
 * Texte d'un PDF, une ligne par ligne visible (morceaux regroupés par hauteur, puis de gauche à droite).
 * `null` si le fichier n'est pas un PDF lisible. Un PDF scanné (une image) ne contient pas de texte : liste vide.
 */
export async function pdfLines(file: Buffer): Promise<string[] | null> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
  try {
    pdf = await getDocumentProxy(new Uint8Array(file))
  } catch {
    return null
  }
  const lines: string[] = []
  for (let n = 1; n <= Math.min(pdf.numPages, 10); n++) {
    const page = await pdf.getPage(n)
    const content = await page.getTextContent()
    const items: Item[] = []
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width })
    }
    // Du haut vers le bas ; deux morceaux à moins de 3 points de hauteur d'écart sont sur la même ligne.
    items.sort((a, b) => b.y - a.y || a.x - b.x)
    const rows: Item[][] = []
    for (const it of items) {
      const row = rows.at(-1)
      if (row && Math.abs(row[0].y - it.y) < 3) row.push(it)
      else rows.push([it])
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x)
      let text = ''
      let end = -Infinity
      for (const it of row) {
        if (text && it.x - end > 1 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' '
        text += it.str
        end = it.x + it.w
      }
      const line = text.replace(/[\s  ]+/g, ' ').trim()
      if (line) lines.push(line)
    }
  }
  await pdf.cleanup()
  return lines
}
