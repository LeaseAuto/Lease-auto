// Règles simples contre les messages publicitaires envoyés par les formulaires (sans captcha).

/** Numéro français (0X XX XX XX XX, +33…) ou international avec indicatif (+…). « 1000000000 » est refusé. */
export function isPhone(v: string): boolean {
  const d = v.replace(/[\s.\-()]/g, '')
  return /^(?:0|\+33|0033)[1-9]\d{8}$/.test(d) || /^(?:\+|00)(?!33)[1-9]\d{8,13}$/.test(d)
}

/** Lien ou nom de site dans un message (les adresses e-mail sont tolérées, pas les sites). */
export function hasLink(text: string): boolean {
  return /https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(?:com|net|org|info|biz|online|site|shop|store|xyz|top|link|click|io|co|ru|cn|id|app|dev|me)\b/i.test(text.replace(/[^\s@]+@[^\s@]+/g, ' '))
}
