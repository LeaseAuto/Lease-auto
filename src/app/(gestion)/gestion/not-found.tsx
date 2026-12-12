import { SearchX } from 'lucide-react'
import Link from 'next/link'

import { btn } from '@/components/gestion/ui'

/** Fiche introuvable dans la console (supprimée, ou mauvaise adresse). */
export default function GestionNotFound() {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-soft text-ink-2">
        <SearchX className="size-6" aria-hidden />
      </span>
      <h1 className="text-xl font-black text-primary">Fiche introuvable</h1>
      <p className="mt-2 text-sm text-ink-2">Elle a peut-être été supprimée, ou l’adresse est incomplète.</p>
      <div className="mt-6 flex justify-center">
        <Link href="/gestion" className={btn.primary}>Tableau de bord</Link>
      </div>
    </div>
  )
}
