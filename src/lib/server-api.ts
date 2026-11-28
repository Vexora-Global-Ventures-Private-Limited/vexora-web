import type { SearchDocument, SearchResult } from "@/store/api/searchApi"

/**
 * Server-side helpers (metadata, sitemap, JSON-LD). These run on the Next
 * server, so a relative /api/v1 URL won't work — use the real API base, or
 * the local dev proxy target when NEXT_PUBLIC_API_BASE_URL is left empty.
 */
export const SERVER_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_PROXY_TARGET || "").replace(/\/+$/, "")

/** Public site origin for absolute URLs (sitemap, canonical, social tags). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://vxp2.vercel.app").replace(/\/+$/, "")

/** GET /properties/{slug} — live listings only (anything else is a 404 → null). Cached 5 min, like the backend. */
export async function fetchPublicProperty(slug: string): Promise<SearchDocument | null> {
  if (!SERVER_API_BASE) return null
  try {
    const res = await fetch(`${SERVER_API_BASE}/api/v1/properties/${encodeURIComponent(slug)}`, { next: { revalidate: 300 } })
    if (!res.ok) return null
    return ((await res.json()) as { data: SearchDocument }).data
  } catch {
    return null
  }
}

/** One page of GET /search (live listings). Null on any failure. */
export async function fetchSearchPage(page: number, limit: number): Promise<SearchResult | null> {
  if (!SERVER_API_BASE) return null
  try {
    const res = await fetch(`${SERVER_API_BASE}/api/v1/search?page=${page}&limit=${limit}`, { next: { revalidate: 3600 } })
    if (!res.ok) return null
    return ((await res.json()) as { data: SearchResult }).data
  } catch {
    return null
  }
}
