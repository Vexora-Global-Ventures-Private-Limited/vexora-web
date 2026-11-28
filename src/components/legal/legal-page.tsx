import Link from "next/link"
import { ArrowLeft, FileText } from "lucide-react"
import { ROUTES } from "@/lib/routes"
import { isPublished, type LegalDoc } from "@/content/legal"

/** Shared layout for the legal and company pages (Terms, Privacy, …). */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const published = isPublished(doc)
  return (
    <div className="min-h-screen bg-brand-surface">
      <header className="sticky top-0 z-30 border-b border-brand-border-light bg-card/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4 sm:px-6">
          <Link
            href={ROUTES.home}
            className="grid h-10 w-10 place-items-center border border-brand-border-light text-brand-secondary hover:bg-brand-surface"
            aria-label="Back to home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link href={ROUTES.home} className="font-serif text-lg font-bold text-brand-secondary">
            VXP
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="font-serif text-3xl font-bold text-brand-secondary sm:text-4xl">{doc.title}</h1>
        {doc.lastUpdated && <p className="mt-2 text-xs text-brand-secondary/55">Last updated {doc.lastUpdated}</p>}

        {published ? (
          <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-brand-secondary/85">
            {doc.sections.map((section, i) => (
              <section key={i}>
                {section.heading && <h2 className="font-serif text-xl font-bold text-brand-secondary">{section.heading}</h2>}
                {section.paragraphs.map((p, j) => (
                  <p key={j} className={section.heading || j > 0 ? "mt-3" : undefined}>
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </div>
        ) : (
          <div className="mt-8 flex items-start gap-3 border border-brand-border bg-card p-6">
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary-dark" />
            <p className="text-sm leading-relaxed text-brand-secondary/75">
              This page is being finalised and will be published here before launch.
            </p>
          </div>
        )}

        <nav aria-label="Legal" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-brand-border-light pt-6 text-xs font-semibold text-brand-secondary/60">
          <Link href={ROUTES.terms} className="hover:text-brand-secondary">Terms</Link>
          <Link href={ROUTES.privacy} className="hover:text-brand-secondary">Privacy</Link>
          <Link href={ROUTES.refundPolicy} className="hover:text-brand-secondary">Refunds</Link>
          <Link href={ROUTES.about} className="hover:text-brand-secondary">About</Link>
          <Link href={ROUTES.contact} className="hover:text-brand-secondary">Contact</Link>
          <Link href={ROUTES.help} className="hover:text-brand-secondary">Help</Link>
        </nav>
      </main>
    </div>
  )
}

/** Page metadata for a legal page — noindex until the real text is in. */
export function legalMetadata(doc: LegalDoc) {
  return {
    title: `${doc.title} | VXP`,
    description: doc.summary,
    ...(isPublished(doc) ? {} : { robots: { index: false, follow: true } }),
  }
}
