import type { Metadata } from "next"
import { PropertyDetailPage } from "@/components/pages/property-detail-page"
import { formatPaise } from "@/lib/api-mappers"
import { ROUTES } from "@/lib/routes"
import { SITE_URL, fetchPublicProperty } from "@/lib/server-api"
import type { SearchDocument } from "@/store/api/searchApi"

/**
 * Real <title>/description, canonical URL and social image per listing (the
 * page body itself renders client-side), plus schema.org JSON-LD. Same
 * public GET /properties/:slug the page calls; the backend caches it for
 * 5 minutes, so this re-validates on the same beat (and both calls below
 * share one cached fetch).
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id: slug } = await params
  const doc = await fetchPublicProperty(slug)
  if (!doc) return { title: "Listing not available — VXP", robots: { index: false } }
  const place = [doc.locality, doc.city].filter(Boolean).join(", ")
  const price = doc.price ? formatPaise(doc.price) : null
  const title = `${doc.title}${place ? ` — ${place}` : ""} | VXP`
  const description =
    doc.description?.trim().slice(0, 160) ||
    [`For ${doc.purpose}`, place, price].filter(Boolean).join(" · ") + " — verified listing on VXP."
  const url = `${SITE_URL}${ROUTES.propertyDetail(doc.slug || slug)}`
  const images = (doc.photos ?? []).filter((p) => /^https:\/\//i.test(p)).slice(0, 1)
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: "VXP", ...(images.length ? { images } : {}) },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, ...(images.length ? { images } : {}) },
  }
}

/** schema.org RealEstateListing — only fields the API actually returns. */
function listingJsonLd(doc: SearchDocument, slug: string) {
  const url = `${SITE_URL}${ROUTES.propertyDetail(doc.slug || slug)}`
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: doc.title,
    url,
    ...(doc.description ? { description: doc.description.slice(0, 500) } : {}),
    ...(doc.photos?.length ? { image: doc.photos.filter((p) => /^https:\/\//i.test(p)).slice(0, 5) } : {}),
    ...(doc.price
      ? { offers: { "@type": "Offer", price: (doc.price / 100).toFixed(0), priceCurrency: "INR", businessFunction: doc.purpose === "rent" ? "LeaseOut" : "Sell", url } }
      : {}),
    contentLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(doc.locality ? { streetAddress: doc.locality } : {}),
        ...(doc.city ? { addressLocality: doc.city } : {}),
        ...(doc.state ? { addressRegion: doc.state } : {}),
        addressCountry: "IN",
      },
    },
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const doc = await fetchPublicProperty(id)
  return (
    <>
      {doc && (
        <script
          type="application/ld+json"
          // JSON-LD must be inline. Escape "<" so listing text can't close the tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(listingJsonLd(doc, id)).replace(/</g, "\\u003c") }}
        />
      )}
      <PropertyDetailPage propertyId={id} />
    </>
  )
}
