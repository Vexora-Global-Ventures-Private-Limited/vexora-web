"use client"

import { isCrmFeatureOn } from "@/lib/crm/demo-mode"

/**
 * Lead source + ad attribution (CRM spec §19). An ad click lands on VXP with
 * `?vxp_ad=<adId>`; we keep it for 24 h in this tab's session and send it
 * with the next contact. Only sent once the backend accepts these fields
 * (feature "leadSource"), so the live API never sees unknown keys.
 */
const KEY = "vxp-ad-attribution"
const TTL = 24 * 3_600_000

export function captureAdFromUrl() {
  try {
    const adId = new URLSearchParams(window.location.search).get("vxp_ad")
    if (adId && /^[a-f0-9]{24}$/i.test(adId)) sessionStorage.setItem(KEY, JSON.stringify({ adId, at: Date.now() }))
  } catch {
    // storage blocked — attribution is best-effort
  }
}

function currentAd(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const { adId, at } = JSON.parse(raw) as { adId: string; at: number }
    return Date.now() - at < TTL ? adId : null
  } catch {
    return null
  }
}

export type LeadSource = "listing_page" | "project_page" | "search" | "featured_ad"

/** Extra POST /leads fields: `{ source, adId? }`, or `{}` while the backend doesn't accept them. */
export function leadSourceFields(fallback: LeadSource): { source?: LeadSource; adId?: string } {
  if (!isCrmFeatureOn("leadSource")) return {}
  const adId = currentAd()
  return adId ? { source: "featured_ad", adId } : { source: fallback }
}
