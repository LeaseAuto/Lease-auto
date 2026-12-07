import { describe, expect, it } from 'vitest'

import { hasLink, isPhone } from '@/lib/spam-rules'

describe('règles anti-spam', () => {
  it('accepte les numéros français et internationaux, refuse les faux', () => {
    for (const ok of ['06 41 59 86 88', '01.84.21.83.93', '+33 6 41 59 86 88', '0033641598688', '+32 470 12 34 56']) expect(isPhone(ok), ok).toBe(true)
    for (const ko of ['1000000000', '0000000000', '12345', '0041']) expect(isPhone(ko), ko).toBe(false)
  })

  it('repère les liens et noms de sites, pas les messages normaux', () => {
    expect(hasLink('Add your listing at tourist-network.com - it costs nothing.')).toBe(true)
    expect(hasLink('Pour un véhicule en LOA ? https://dropshare.online/fr/fin/lease-auto')).toBe(true)
    expect(hasLink('Voir www.exemple.fr')).toBe(true)
    expect(hasLink('Bonjour, la T-Roc 1.5 TSI est-elle disponible ? Mon mail : jean.dupont@gmail.com. Merci.M.Dupont')).toBe(false)
  })
})
