'use client'

import { AlertTriangle, RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { useEffect } from 'react'

import { btn } from '@/components/gestion/ui'
import { errorText } from '@/lib/error-text'

/** Erreur d'un écran de la console : le menu reste affiché, on peut réessayer ou revenir au tableau de bord. */
export default function GestionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error])
  const t = errorText(error)
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <AlertTriangle className="size-6" aria-hidden />
      </span>
      <h1 className="text-xl font-black text-primary">{t.title}</h1>
      <p className="mt-2 text-sm text-ink-2">{t.reload ? t.text : 'Cet écran n’a pas pu s’afficher. Vos données ne sont pas perdues : réessayez, ou revenez au tableau de bord.'}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => (t.reload ? window.location.reload() : reset())} className={btn.primary}>
          <RotateCcw className="size-4" aria-hidden /> {t.reload ? 'Recharger la page' : 'Réessayer'}
        </button>
        <Link href="/gestion" className={btn.ghost}>Tableau de bord</Link>
      </div>
      {error.digest ? <p className="mt-6 text-xs text-ink-3">Si cela continue, transmettez ce code au prestataire : {error.digest}</p> : null}
    </div>
  )
}
