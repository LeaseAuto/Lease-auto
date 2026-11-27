/**
 * Indexation Google autorisée seulement sur le vrai domaine (lease-auto.fr). Sur une adresse de préversion
 * (*.vercel.app, *.cleverapps.io…), avant la bascule du domaine, le site ferait doublon avec l'ancien : rien n'est indexé.
 */
export const indexable = (() => {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return false
  try {
    return /(^|\.)lease-auto\.fr$/.test(new URL(process.env.NEXT_PUBLIC_SERVER_URL ?? '').hostname)
  } catch {
    return false
  }
})()
