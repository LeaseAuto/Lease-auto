import { Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { NewsletterForm } from '@/components/forms/SimpleForms'
import { normalizeSocial } from '@/components/gestion/reglages/shared'
import { FacebookLogo, InstagramLogo, TikTokLogo } from '@/components/ui/SocialLogos'
import { telHref } from '@/lib/format'
import { getSettings, payloadClient } from '@/lib/payload'

const linkClass = 'inline-block py-1.5 text-white/60 transition-colors hover:text-white'

export async function Footer() {
  const settings = await getSettings()
  const payload = await payloadClient()
  const [brands, localPages] = await Promise.all([
    payload.find({ collection: 'brands', limit: 8, sort: 'name', depth: 0, select: { name: true, slug: true } }),
    payload.find({
      collection: 'local-pages',
      where: { _status: { equals: 'published' } },
      limit: 8,
      depth: 0,
      select: { city: true, slug: true },
    }),
  ])
  const c = settings.company ?? {}
  // Réseaux renseignés dans Gestion > Réglages > Réseaux sociaux ; un réseau vide n'est pas affiché.
  const socials = (
    [
      { key: 'facebook', name: 'Facebook', Logo: FacebookLogo },
      { key: 'instagram', name: 'Instagram', Logo: InstagramLogo },
      { key: 'tiktok', name: 'TikTok', Logo: TikTokLogo },
    ] as const
  )
    .map((s) => ({ ...s, url: normalizeSocial(s.key, settings.social?.[s.key] ?? '') }))
    .filter((s) => s.url)

  return (
    <footer className="bg-primary pb-[calc(4.75rem+env(safe-area-inset-bottom))] text-white sm:pb-0">
      {/* Bandeau d'appel à l'action */}
      <div className="border-b border-white/10">
        <div className="container-site flex flex-col items-center justify-between gap-6 py-10 sm:py-14 lg:flex-row">
          <div className="text-center lg:text-left">
            <p className="mb-2 text-xl font-black sm:text-2xl lg:text-3xl">
              Prêt à rouler dans votre <span className="text-accent-on-dark">prochaine voiture</span> ?
            </p>
            <p className="text-sm text-white/55 sm:text-base">Dossier en ligne, étude personnalisée, garantie 12 mois.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/demande" className="btn-primary">
              Demander un financement
            </Link>
            <Link href="/simulateur" className="btn-ghost border-white/15! bg-white/5! text-white! hover:bg-white/10!">
              Simuler ma mensualité
            </Link>
          </div>
        </div>
      </div>

      <div className="container-site">
        <div className="grid gap-10 border-b border-white/10 py-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="mb-4 inline-flex rounded-xl bg-white px-4 py-3">
              <Image src="/images/logo-lease-auto.png" alt="Lease Auto" width={456} height={85} className="h-8 w-auto" />
            </div>
            <p className="mb-5 max-w-sm text-sm leading-relaxed text-white/55">
              Véhicules d’occasion contrôlés et garantis, financés en LOA, LLD ou crédit, livrés partout en France depuis notre
              agence d’Épinay-sur-Seine.
            </p>
            <ul className="space-y-1 text-sm text-white/70">
              {c.address && (
                <li className="flex gap-2.5">
                  <MapPin className="mt-1.5 size-4 shrink-0 text-accent-on-dark" aria-hidden />
                  {c.mapsUrl ? (
                    <a href={c.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-block py-1 hover:text-white">
                      {c.address}, {c.postalCode} {c.city}
                    </a>
                  ) : (
                    <span>
                      {c.address}, {c.postalCode} {c.city}
                    </span>
                  )}
                </li>
              )}
              {c.phone && (
                <li className="flex gap-2.5">
                  <Phone className="mt-1.5 size-4 shrink-0 text-accent-on-dark" aria-hidden />
                  <a href={telHref(c.phone)} className="inline-block py-1 hover:text-white">
                    {c.phone}
                  </a>
                </li>
              )}
              {c.email && (
                <li className="flex gap-2.5">
                  <Mail className="mt-1.5 size-4 shrink-0 text-accent-on-dark" aria-hidden />
                  <a href={`mailto:${c.email}`} className="inline-block py-1 hover:text-white">
                    {c.email}
                  </a>
                </li>
              )}
            </ul>
            {socials.length > 0 && (
              <ul className="mt-5 flex gap-3" aria-label="Lease Auto sur les réseaux sociaux">
                {socials.map(({ key, name, url, Logo }) => (
                  <li key={key}>
                    <a href={url} target="_blank" rel="noopener noreferrer" title={`Lease Auto sur ${name}`} className="block rounded-lg transition hover:scale-105 hover:opacity-90">
                      <Logo className="size-9" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 max-w-sm">
              <p className="mb-2 text-xs font-bold tracking-widest text-white/80 uppercase">Newsletter</p>
              <p className="mb-3 text-xs text-white/50">Les nouveaux arrivages et nos offres, une à deux fois par mois.</p>
              <NewsletterForm />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:col-span-8">
            <FooterColumn title="Véhicules">
              <li><Link href="/vehicules" className={linkClass}>Tout le stock</Link></li>
              {brands.docs.map((b) => (
                <li key={b.id}><Link href={`/vehicules/${b.slug}`} className={linkClass}>{b.name} d’occasion</Link></li>
              ))}
            </FooterColumn>
            <FooterColumn title="Financement">
              <li><Link href="/financement/loa" className={linkClass}>LOA</Link></li>
              <li><Link href="/financement/lld" className={linkClass}>LLD</Link></li>
              <li><Link href="/financement/credit" className={linkClass}>Crédit auto</Link></li>
              <li><Link href="/simulateur" className={linkClass}>Simulateur</Link></li>
              <li><Link href="/reprise" className={linkClass}>Estimer ma reprise</Link></li>
            </FooterColumn>
            <FooterColumn title="Lease Auto">
              <li><Link href="/agence" className={linkClass}>L’agence</Link></li>
              <li><Link href="/rendez-vous" className={linkClass}>Prendre rendez-vous</Link></li>
              <li><Link href="/guides" className={linkClass}>Guides et conseils</Link></li>
              <li><Link href="/faq" className={linkClass}>FAQ</Link></li>
              <li><Link href="/documents" className={linkClass}>Documents à transmettre</Link></li>
              <li><Link href="/contact" className={linkClass}>Contact</Link></li>
            </FooterColumn>
            <FooterColumn title="Horaires">
              {(settings.openingHours ?? []).length > 0 ? (
                settings.openingHours!.map((h) => (
                  <li key={h.id ?? h.days} className="py-1 text-white/60">
                    <span className="block font-semibold text-white/80">{h.days}</span>
                    {h.hours}
                  </li>
                ))
              ) : (
                <li className="flex gap-2 py-1 text-white/60">
                  <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Sur rendez-vous
                </li>
              )}
            </FooterColumn>
          </div>
        </div>

        {localPages.docs.length > 0 && (
          <div className="border-b border-white/10 py-7 text-sm">
            <p className="mb-3 text-xs font-bold tracking-widest text-white/80 uppercase">Nous livrons aussi</p>
            <ul className="flex flex-wrap gap-x-5">
              {localPages.docs.map((p) => (
                <li key={p.id}><Link href={`/voiture-occasion/${p.slug}`} className={linkClass}>{p.city}</Link></li>
              ))}
            </ul>
          </div>
        )}

        {/* Mentions obligatoires (PUB-02) */}
        <div className="flex flex-col gap-4 py-6 text-xs text-white/45 lg:flex-row lg:items-center lg:justify-between">
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            <span className="font-semibold text-white/60">{c.name}{c.legalForm && `, ${c.legalForm}`}</span>
            {c.siren && <span>SIREN {c.siren}</span>}
            {c.rcs && <span>RCS {c.rcs}</span>}
            {c.orias && <span>Intermédiaire en opérations de banque, ORIAS n° {c.orias} (orias.fr)</span>}
          </p>
          <ul className="flex flex-wrap items-center gap-x-4">
            <li><Link href="/mentions-legales" className="inline-block py-1 hover:text-white">Mentions légales</Link></li>
            <li><Link href="/confidentialite" className="inline-block py-1 hover:text-white">Confidentialité</Link></li>
            <li><Link href="/cookies" className="inline-block py-1 hover:text-white">Cookies</Link></li>
            <li><Link href="/conditions-generales" className="inline-block py-1 hover:text-white">Conditions générales</Link></li>
            <li className="flex items-center gap-1.5 py-1"><ShieldCheck className="size-3.5" aria-hidden /> © {new Date().getFullYear()} Lease Auto</li>
          </ul>
        </div>

        <div className="flex justify-center border-t border-white/10 py-6">
          <a
            href="https://magar-developpement.fr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-3 rounded-2xl bg-white px-4 py-2 transition hover:bg-white/90"
          >
            <span className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Développé par</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG externe, pas d'optimisation Next nécessaire */}
            <img src="/images/logo-magar.svg" alt="Magar Développement" width={72} height={66} className="h-14 w-auto" />
          </a>
        </div>
      </div>
    </footer>
  )
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-4 text-xs font-bold tracking-widest text-white/80 uppercase">{title}</p>
      <ul className="space-y-1 text-sm">{children}</ul>
    </div>
  )
}
