import type { MetadataRoute } from "next"
import { ROUTES } from "@/lib/routes"
import { SITE_URL, fetchSearchPage } from "@/lib/server-api"

// Rebuilt at most once an hour.
export const revalidate = 3600

const PAGE_SIZE = 100 // /search has no server-side cap (web #7) — stay at 100.
const MAX_PAGES = 50 // 5,000 listings; a single sitemap file allows 50,000 URLs.

const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: ROUTES.home, priority: 1, changeFrequency: "daily" },
  { path: ROUTES.properties, priority: 0.9, changeFrequency: "daily" },
  { path: ROUTES.commercial, priority: 0.7, changeFrequency: "daily" },
  { path: ROUTES.landLuxuryVilla, priority: 0.7, changeFrequency: "daily" },
  { path: ROUTES.projects, priority: 0.7, changeFrequency: "weekly" },
  { path: ROUTES.cities, priority: 0.6, changeFrequency: "weekly" },
  { path: ROUTES.membership, priority: 0.5, changeFrequency: "monthly" },
]

/**
 * sitemap.xml — the public pages plus every live listing (GET /search, which
 * only returns live listings). If the API is unreachable the static pages
 * are still listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = PUBLIC_PAGES.map((p) => ({
    url: `${SITE_URL}${p.path}`,
    lastModified: now,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }))

  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await fetchSearchPage(page, PAGE_SIZE)
    if (!result || result.hits.length === 0) break
    for (const hit of result.hits) {
      if (!hit.slug) continue
      entries.push({ url: `${SITE_URL}${ROUTES.propertyDetail(hit.slug)}`, changeFrequency: "weekly", priority: 0.8 })
    }
    if (page >= result.totalPages) break
  }

  // Pages overlap on the current search backend (web #26) — drop duplicates.
  const seen = new Set<string>()
  return entries.filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)))
}
