'use client'

import { useEffect } from 'react'

import { errorText } from '@/lib/error-text'

/** Dernier recours, quand la mise en page elle-même plante : page autonome, sans feuille de style. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error])
  const t = errorText(error)
  const button = { padding: '12px 20px', borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: 'pointer', textDecoration: 'none' } as const
  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f6f7fb', color: '#0b1f3a' }}>
        <main style={{ maxWidth: 520, margin: '12vh auto', padding: 24, textAlign: 'center' }}>
          <p style={{ fontWeight: 800, letterSpacing: 1, color: '#d6202c', textTransform: 'uppercase', fontSize: 13 }}>Lease Auto</p>
          <h1 style={{ fontSize: 26, margin: '8px 0' }}>{t.title}</h1>
          <p style={{ color: '#4b5568', lineHeight: 1.5 }}>{t.reload ? t.text : 'Le site rencontre un problème passager. Réessayez dans quelques minutes.'}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 24, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => (t.reload ? window.location.reload() : reset())} style={{ ...button, border: 0, background: '#d6202c', color: '#fff' }}>
              {t.reload ? 'Recharger la page' : 'Réessayer'}
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- rechargement complet voulu : la mise en page a planté */}
            <a href="/" style={{ ...button, border: '1px solid #d9dee8', background: '#fff', color: '#0b1f3a' }}>Retour à l’accueil</a>
          </div>
          {error.digest ? <p style={{ marginTop: 24, fontSize: 12, color: '#8a93a6' }}>Code : {error.digest}</p> : null}
        </main>
      </body>
    </html>
  )
}
