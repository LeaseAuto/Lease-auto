import { describe, expect, it } from 'vitest'

import { missingRequired } from '@/lib/required-documents'

describe('missingRequired', () => {
  it('une seule pièce jointe ne rend pas le dossier complet', () => {
    expect(missingRequired('cdi', ['id']).map((d) => d.kind)).toEqual(['address', 'payslips', 'bank', 'tax', 'rib', 'other'])
  })
  it('toutes les pièces du profil reçues : rien ne manque', () => {
    expect(missingRequired('cdi', ['id', 'address', 'payslips', 'bank', 'tax', 'rib', 'other'])).toEqual([])
  })
  it('profil entreprise : liste des pièces entreprise', () => {
    expect(missingRequired('societe', ['id', 'kbis', 'rib', 'accounts', 'bank', 'tax'])).toEqual([])
  })
})
