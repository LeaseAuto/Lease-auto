'use server'

import { isSlotAvailable } from '@/lib/agenda'
import { notifyNewRequest } from '@/lib/notifications'
import { payloadClient } from '@/lib/payload'
import { emailEnabled, uploadsEnabled } from '@/lib/services'
import { checkSpam } from '@/lib/spam'
import { missingRequired } from '@/lib/required-documents'
import { hasLink, isPhone } from '@/lib/spam-rules'
import { DOCUMENT_KINDS, readFiles } from '@/lib/uploads'
import type { Document, Request } from '@/payload-types'

export type ActionResult = { ok: true; reference?: string; message?: string } | { ok: false; error: string }

const str = (form: FormData, key: string, max = 500) => String(form.get(key) ?? '').trim().slice(0, max)
const num = (form: FormData, key: string) => {
  const v = Number(String(form.get(key) ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(v) && v >= 0 ? v : undefined
}
const BAD_EMAIL = 'Vérifiez votre adresse e-mail : elle doit ressembler à nom@exemple.fr.'
const BAD_PHONE = 'Vérifiez votre numéro : 10 chiffres (06 12 34 56 78) ou avec l’indicatif du pays (+32…).'
const DOWN = 'Le service est momentanément indisponible. Réessayez dans quelques minutes, ou appelez-nous.'
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

const pick = <T extends string>(value: string, allowed: readonly T[]) => (allowed.includes(value as T) ? (value as T) : undefined)

/** PUB-03 / PUB-12 / PUB-13 : demande de financement, reprise, contact ou rappel. */
export async function submitRequest(form: FormData): Promise<ActionResult> {
  const spam = await checkSpam(form)
  if (spam) return { ok: false, error: spam }

  const type = pick(str(form, 'type'), ['financing', 'tradein', 'contact', 'callback'] as const)
  const firstName = str(form, 'firstName', 80)
  const lastName = str(form, 'lastName', 80)
  const email = str(form, 'email', 160).toLowerCase()
  const phone = str(form, 'phone', 30)

  if (!type) return { ok: false, error: 'Formulaire incomplet. Rechargez la page, puis renvoyez votre demande.' }
  if (!firstName || !lastName) return { ok: false, error: 'Merci d’indiquer votre prénom et votre nom.' }
  if (!isEmail(email)) return { ok: false, error: BAD_EMAIL }
  if (!isPhone(phone)) return { ok: false, error: BAD_PHONE }
  if (hasLink(str(form, 'message', 3000))) return { ok: false, error: 'Les liens et adresses de sites ne sont pas acceptés dans le message. Retirez-les, puis renvoyez.' }
  if (form.get('privacy') !== 'on') return { ok: false, error: 'Merci d’accepter la politique de confidentialité.' }

  // Sans stockage de fichiers, les pièces ne sont pas proposées : on ignore ce qui arriverait quand même.
  const files = uploadsEnabled() ? readFiles(form, type === 'tradein' ? 'photos' : 'documents') : []
  if (typeof files === 'string') return { ok: false, error: files }

  const payload = await payloadClient()
  const vehicleId = num(form, 'vehicle')
  const vehicle = vehicleId
    ? await payload.findByID({ collection: 'vehicles', id: vehicleId, depth: 0, overrideAccess: false }).catch(() => null)
    : null

  const data: Partial<Request> = {
    type,
    status: 'new',
    firstName,
    lastName,
    email,
    phone,
    postalCode: str(form, 'postalCode', 10),
    message: str(form, 'message', 3000),
    marketingConsent: form.get('marketing') === 'on',
    source: str(form, 'source', 120) || undefined,
  }

  if (type === 'financing') {
    Object.assign(data, {
      vehicle: vehicle?.id,
      formula: pick(str(form, 'formula'), ['loa', 'lld', 'credit'] as const),
      months: num(form, 'months'),
      deposit: num(form, 'deposit'),
      profile: pick(str(form, 'profile'), ['cdi', 'cdd', 'independant', 'societe', 'retraite', 'autre'] as const),
      monthlyIncome: num(form, 'monthlyIncome'),
      monthlyBudget: num(form, 'monthlyBudget'),
      missingDocuments: true, // remis à faux plus bas si toutes les pièces demandées sont jointes
    })
  }
  if (type === 'tradein') {
    data.tradeIn = {
      brand: str(form, 'tiBrand', 60),
      model: str(form, 'tiModel', 80),
      year: num(form, 'tiYear'),
      mileage: num(form, 'tiMileage'),
    }
  }

  let requestId: number | undefined
  try {
    const request = await payload.create({ collection: 'requests', data: data as Request, overrideAccess: true, context: { skipEmails: true } })
    requestId = request.id

    // Un fichier refusé ou un stockage en panne ne doit jamais faire perdre la demande : elle est gardée, marquée « pièces manquantes ».
    const kinds = form.getAll('documentKinds').map(String)
    const uploaded: Document[] = []
    let failedFiles = 0
    for (const [i, file] of files.entries()) {
      try {
        const doc = await payload.create({
          collection: 'documents',
          data: {
            request: request.id,
            kind: type === 'tradein' ? 'tradein-photo' : (pick(kinds[i] ?? '', DOCUMENT_KINDS) ?? 'other'),
          },
          file: { data: Buffer.from(await file.arrayBuffer()), mimetype: file.type, name: file.name, size: file.size },
          overrideAccess: true,
        })
        uploaded.push(doc)
      } catch (err) {
        failedFiles++
        payload.logger.error({ err, request: request.id }, 'Fichier non enregistré, demande conservée')
      }
    }
    if (type === 'financing' && uploaded.length && !missingRequired(data.profile, uploaded.map((d) => d.kind)).length) {
      await payload.update({ collection: 'requests', id: request.id, data: { missingDocuments: false }, overrideAccess: true, context: { skipEmails: true } })
      request.missingDocuments = false
    }
    if (type === 'tradein' && uploaded.length) {
      await payload.update({
        collection: 'requests',
        id: request.id,
        data: { tradeIn: { ...data.tradeIn, photos: uploaded.map((d) => d.id) } },
        overrideAccess: true,
        context: { skipEmails: true },
      })
    }

    if (form.get('marketing') === 'on') await upsertSubscriber(email, firstName, { newsletter: true })

    await notifyNewRequest(payload, request, uploaded.length)
    const notes = [
      emailEnabled() ? 'Un récapitulatif vous a été envoyé par e-mail.' : '',
      failedFiles ? `${failedFiles} fichier(s) n’ont pas pu être enregistrés : un conseiller vous indiquera comment nous les transmettre.` : '',
    ]
    return { ok: true, reference: request.reference ?? undefined, message: notes.filter(Boolean).join(' ') || undefined }
  } catch (err) {
    if (requestId) {
      await payload.delete({ collection: 'documents', where: { request: { equals: requestId } }, overrideAccess: true }).catch(() => undefined)
      await payload.delete({ collection: 'requests', id: requestId, overrideAccess: true }).catch(() => undefined)
    }
    payload.logger.error({ err }, 'Échec de création de demande')
    const detail = JSON.stringify(err)
    const fileRejected = /pdf|mime|file type|Invalid file/i.test(detail)
    return {
      ok: false,
      error: fileRejected
        ? 'Fichier refusé. Envoyez un PDF complet ou une photo JPG, PNG ou HEIC.'
        : DOWN,
    }
  }
}

/** PUB-14 : réservation d'un créneau d'essai ou de passage en agence. */
export async function bookAppointment(form: FormData): Promise<ActionResult> {
  const spam = await checkSpam(form)
  if (spam) return { ok: false, error: spam }

  const name = str(form, 'name', 120)
  const email = str(form, 'email', 160).toLowerCase()
  const phone = str(form, 'phone', 30)
  const startsAt = str(form, 'startsAt', 40)
  const kind = pick(str(form, 'kind'), ['test-drive', 'visit', 'delivery'] as const) ?? 'visit'

  if (!name) return { ok: false, error: 'Merci d’indiquer votre nom.' }
  if (!isEmail(email)) return { ok: false, error: BAD_EMAIL }
  if (!isPhone(phone)) return { ok: false, error: BAD_PHONE }
  if (form.get('privacy') !== 'on') return { ok: false, error: 'Merci d’accepter la politique de confidentialité.' }

  const payload = await payloadClient()
  try {
    if (!(await isSlotAvailable(payload, startsAt))) return { ok: false, error: 'Ce créneau vient d’être pris. Choisissez-en un autre.' }
    const vehicleId = num(form, 'vehicle')
    await payload.create({
      collection: 'appointments',
      data: { name, email, phone, startsAt, kind, status: 'confirmed', vehicle: vehicleId || undefined },
      overrideAccess: true,
    })
  } catch (err) {
    payload.logger.error({ err }, 'Échec de prise de rendez-vous')
    return { ok: false, error: `Le rendez-vous n’a pas pu être enregistré. ${DOWN}` }
  }
  return { ok: true, message: emailEnabled() ? 'Rendez-vous confirmé. Vous allez recevoir un e-mail récapitulatif.' : 'Rendez-vous confirmé. À bientôt à l’agence !' }
}

async function upsertSubscriber(email: string, firstName: string | undefined, data: { newsletter?: boolean; alertEnabled?: boolean; criteria?: Record<string, unknown> }) {
  const payload = await payloadClient()
  const { docs } = await payload.find({ collection: 'subscribers', where: { email: { equals: email } }, limit: 1, overrideAccess: true })
  const consentAt = new Date().toISOString()
  if (docs[0]) {
    await payload.update({ collection: 'subscribers', id: docs[0].id, data: { ...data, consentAt, firstName: firstName || docs[0].firstName }, overrideAccess: true })
  } else {
    await payload.create({ collection: 'subscribers', data: { email, firstName, consentAt, ...data }, overrideAccess: true })
  }
}

/** PUB-15 : alerte véhicule (critères) ou simple inscription à la newsletter. */
export async function subscribe(form: FormData): Promise<ActionResult> {
  const spam = await checkSpam(form)
  if (spam) return { ok: false, error: spam }

  const email = str(form, 'email', 160).toLowerCase()
  if (!isEmail(email)) return { ok: false, error: BAD_EMAIL }
  if (form.get('consent') !== 'on') return { ok: false, error: 'Merci de confirmer votre accord pour recevoir nos e-mails.' }

  try {
    return await saveSubscription(form, email)
  } catch (err) {
    console.error('Échec d’inscription', err)
    return { ok: false, error: DOWN }
  }
}

async function saveSubscription(form: FormData, email: string): Promise<ActionResult> {
  const mode = str(form, 'mode')
  if (mode === 'alert') {
    const brands = form.getAll('brands').map(Number).filter(Boolean)
    const fuels = form
      .getAll('fuels')
      .map(String)
      .filter((f) => ['essence', 'diesel', 'hybride', 'hybride-rechargeable', 'electrique', 'gpl'].includes(f))
    await upsertSubscriber(email, str(form, 'firstName', 80) || undefined, {
      alertEnabled: true,
      criteria: { brands, fuels, maxPrice: num(form, 'maxPrice'), maxMonthly: num(form, 'maxMonthly'), maxMileage: num(form, 'maxMileage') },
    })
    return { ok: true, message: 'Alerte créée : vous recevrez un e-mail dès qu’un véhicule correspond.' }
  }
  await upsertSubscriber(email, undefined, { newsletter: true })
  return { ok: true, message: 'Inscription confirmée. À bientôt dans votre boîte mail !' }
}
