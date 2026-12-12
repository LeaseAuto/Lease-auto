// Texte lisible pour une erreur affichée par une page d'erreur (error.tsx, global-error.tsx).
// En production, Next masque le détail des erreurs serveur : on ne montre jamais le message brut.

export type ErrorText = { title: string; text: string; reload: boolean }

export function errorText(error: Error & { digest?: string }): ErrorText {
  const msg = `${error?.name ?? ''} ${error?.message ?? ''}`
  if (/ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|Failed to find Server Action/i.test(msg)) {
    return { title: 'Le site vient d’être mis à jour', text: 'Votre page date d’avant la mise à jour. Rechargez-la pour continuer.', reload: true }
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { title: 'Pas de connexion Internet', text: 'Votre appareil n’est plus connecté. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.', reload: false }
  }
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) {
    return { title: 'Le serveur ne répond pas', text: 'La connexion a été coupée. Réessayez dans un instant.', reload: false }
  }
  return { title: 'Un problème est survenu', text: 'Cette page n’a pas pu s’afficher. Réessayez ; si cela continue, revenez dans quelques minutes.', reload: false }
}
