import { describe, expect, it } from 'vitest'

import { matchBrandModel, parseVehicleLines } from '@/lib/gestion/vehicle-doc'

const FICHE = [
  'VOLKSWAGEN T-ROC II 1.5 TSI EVO 150 CH START/STOP STYLE DSG7 5P 25 990€ TTC ou 465€/MOIS',
  'Finition : STYLE',
  'Kilométrage : 49 689 km',
  'Année : 27/04/2022',
  'Puissance fiscale : 8 cv',
  'Emissions de CO2 : 138g/km',
  'Carburant : Essence',
  'Boite de vitesse : Automatique',
  'Couleur : Gris Indium',
  'Financement sur 60 mois avec un Apport de 3 000€ et une mensualité de 465€ TTC (EXTENSION DE GARANTIE 5 ANS un supplément de 26€).',
  'Prix d’achat : 21 658 HT ou 25 990€ TTC',
  'Équipements & options',
  'Extérieur et Châssis',
  'Toit ouvrant',
  'Sécurité',
  'Light Assist : Régulation automatique des feux de route',
  'REPRISE POSSIBLE DE VOTRE ANCIEN VÉHICULE',
  'LEASE AUTO',
  '- par téléphone',
  '42 BOULEVARD FOCH 93800 EPINAY SUR SEINE',
]

describe('fiche véhicule Word', () => {
  it('lit le titre, les caractéristiques, le financement et les équipements', () => {
    const d = parseVehicleLines(FICHE)
    expect(d.title).toBe('VOLKSWAGEN T-ROC II 1.5 TSI EVO 150 CH START/STOP STYLE DSG7 5P')
    expect(d).toMatchObject({ price: 25990, mileage: 49689, year: 2022, firstRegistration: '2022-04-27', fiscalHp: 8, co2: 138, powerHp: 150, doors: 5, fuel: 'essence', gearbox: 'automatique', color: 'Gris Indium' })
    expect(d.monthly).toEqual({ amount: 465, months: 60, deposit: 3000 })
    expect(d.equipment).toEqual(['Toit ouvrant', 'Light Assist : Régulation automatique des feux de route'])
    expect(d.description).toContain('Finition : STYLE')
    expect(d.description).toContain('REPRISE POSSIBLE')
    expect(d.description).not.toContain('BOULEVARD FOCH')
    expect(d.warnings).toEqual([])
  })

  it('recolle un titre coupé sur deux lignes (PDF)', () => {
    const d = parseVehicleLines(['VOLKSWAGEN T-ROC II 1.5 TSI 150 CH STYLE DSG7 5P 25 990€ TTC ou', '465€/MOIS', 'Kilométrage : 49 689 km'])
    expect(d).toMatchObject({ title: 'VOLKSWAGEN T-ROC II 1.5 TSI 150 CH STYLE DSG7 5P', price: 25990, mileage: 49689 })
    expect(d.monthly?.amount).toBe(465)
    expect(d.description).not.toContain('MOIS')
    const e = parseVehicleLines(['AUDI A3 SPORTBACK 1.5 35 150 CH S-LINE', '36 990€ ou 658€/MOIS', 'Kilométrage : 8 549 km'])
    expect(e).toMatchObject({ title: 'AUDI A3 SPORTBACK 1.5 35 150 CH S-LINE', price: 36990, mileage: 8549 })
  })

  it('signale deux mensualités différentes et retient celle du titre', () => {
    const d = parseVehicleLines(['AUDI R8 II 5.2 V10 FSI 570 CH QUATTRO S-TRONIC 139 990€ ou 2 559€/MOIS', 'Financement possible sur 61 mois avec un apport de 15 000€ et une mensualité de 568€ TTC. Prix : 139 990€ TTC'])
    expect(d.price).toBe(139990)
    expect(d.monthly).toEqual({ amount: 2559, months: 61, deposit: 15000 })
    expect(d.warnings).toHaveLength(2)
    expect(d.warnings[0]).toContain('le kilométrage')
  })

  it('prévient quand le document ne suit pas le modèle', () => {
    const d = parseVehicleLines(['Peugeot 208 à vendre', 'Très belle voiture, 12 990 € à débattre.'])
    expect(d.warnings[0]).toMatch(/Non retrouvé.*le kilométrage.*les équipements/)
  })

  it('reconnaît la marque en tête du titre et le modèle le plus précis', () => {
    const brands = [{ id: 1, name: 'AUDI' }, { id: 2, name: 'VOLKSWAGEN' }]
    const models = [{ id: 10, name: 'Q8', brand: 1 }, { id: 11, name: 'Q8 E-TRON', brand: 1 }, { id: 12, name: 'T-ROC', brand: 2 }]
    expect(matchBrandModel('Audi Q8 e-tron 55 quattro', brands, models)).toEqual({ brand: 1, model: 11 })
    expect(matchBrandModel('VOLKSWAGEN T-ROC II 1.5 TSI', brands, models)).toEqual({ brand: 2, model: 12 })
    expect(matchBrandModel('PEUGEOT 208', brands, models)).toEqual({ brand: null, model: null })
  })
})
