'use client'

import { RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { useEffect } from 'react'

import { PageHero } from '@/components/ui/PageHero'
import { errorText } from '@/lib/error-text'

/** Erreur d'une page du site : message en français, bouton pour réessayer, en-tête et pied de page conservés. */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error])
  const t = errorText(error)
  return (
    <>
      <title>Erreur | Lease Auto</title>
      <PageHero compact eyebrow="Erreur" title={t.title} intro={t.text} />
      <div className="container-site flex flex-wrap justify-center gap-3 pb-16">
        <button type="button" onClick={() => (t.reload ? window.location.reload() : reset())} className="btn-primary">
          <RotateCcw className="size-4" aria-hidden /> {t.reload ? 'Recharger la page' : 'Réessayer'}
        </button>
        <Link href="/" className="btn-ghost">Retour à l’accueil</Link>
        <Link href="/contact" className="btn-ghost">Nous contacter</Link>
      </div>
      {error.digest ? <p className="pb-10 text-center text-xs text-ink-3">Code à nous donner si besoin : {error.digest}</p> : null}
    </>
  )
}
