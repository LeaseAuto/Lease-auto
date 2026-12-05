import { ArrowRight, Briefcase, FileUp, Home, UserRound } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { ContactAside } from '@/components/ui/ContactAside'
import { PageHero } from '@/components/ui/PageHero'
import { BUSINESS_DOCS, HOSTED_DOCS, PERSONAL_DOCS, type RequiredDoc } from '@/lib/required-documents'

export const metadata: Metadata = {
  title: 'Documents à transmettre',
  description: 'La liste des justificatifs à fournir pour l’étude de votre financement auto (LOA, LLD, crédit) : particuliers, personnes hébergées, indépendants et entreprises.',
  alternates: { canonical: '/documents' },
}

const Block = ({ icon: Icon, title, intro, docs }: { icon: typeof UserRound; title: string; intro?: string; docs: RequiredDoc[] }) => (
  <section className="card p-6 sm:p-8">
    <h2 className="flex items-center gap-3 text-lg font-black text-primary">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
        <Icon className="size-5 text-accent" aria-hidden />
      </span>
      {title}
    </h2>
    {intro && <p className="mt-3 text-sm text-ink-2">{intro}</p>}
    <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
      {docs.map((d) => (
        <li key={d.label} className="flex gap-2.5">
          <span aria-hidden className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-accent" />
          <span>
            <span className="font-semibold text-primary">{d.label}</span>
            {d.note && <span className="block text-ink-3">{d.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  </section>
)

/** Les pièces demandées pour l'étude d'un dossier, sur une page à part (même liste que le formulaire de demande). */
export default function DocumentsPage() {
  return (
    <>
      <PageHero
        eyebrow="Votre dossier"
        title="Documents à transmettre"
        intro="Les justificatifs à réunir pour l’étude de votre financement. Un dossier complet, c’est une réponse plus rapide."
        crumbs={[{ label: 'Documents à transmettre' }]}
      />
      <div className="container-site grid items-start gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Block icon={UserRound} title="Particuliers" docs={PERSONAL_DOCS} />
          <Block icon={Home} title="Si vous êtes hébergé(e)" intro="À fournir en plus des pièces ci-dessus." docs={HOSTED_DOCS} />
          <Block icon={Briefcase} title="Indépendants et entreprises" docs={BUSINESS_DOCS} />

          <section className="card p-6 sm:p-8">
            <h2 className="flex items-center gap-3 text-lg font-black text-primary">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
                <FileUp className="size-5 text-accent" aria-hidden />
              </span>
              Comment nous les transmettre
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
              <li>
                <strong className="text-primary">Avec votre demande de financement</strong> : vous joignez vos pièces directement dans le formulaire.
              </li>
              <li>
                <strong className="text-primary">Plus tard, depuis votre espace client</strong> : vous ajoutez les pièces manquantes avec la référence de votre demande.
              </li>
              <li>
                <strong className="text-primary">Formats acceptés</strong> : photo ou PDF, lisible et en entier (recto et verso pour la pièce d’identité).
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/demande" className="btn-primary">
                Faire ma demande <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/mon-espace" className="btn-ghost">
                Ajouter des pièces à mon dossier
              </Link>
            </div>
          </section>
        </div>
        <ContactAside />
      </div>
    </>
  )
}
