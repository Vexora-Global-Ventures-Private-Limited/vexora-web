"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { Tier } from "@/lib/nav-store"
import { CRM_LIVE, type CrmFeature } from "@/lib/crm/live-features"

/**
 * CRM demo mode: every CRM request is answered by an in-browser stand-in
 * (src/lib/crm/mock) that implements CRM-API-SPEC-FOR-AMAAN.md with sample
 * data. Local development builds only — a production build can never turn
 * it on, so real users never see sample data and nothing is written to the
 * production backend while it's on.
 */
export const CRM_DEMO_ALLOWED = process.env.NODE_ENV !== "production"

type DemoState = {
  enabled: boolean
  /** Preview the CRM as another seller tier (Mercury list vs Jupiter/Venus board). */
  tierOverride: Exclude<Tier, "F"> | null
  setEnabled: (enabled: boolean) => void
  setTierOverride: (tier: Exclude<Tier, "F"> | null) => void
}

export const useCrmDemo = create<DemoState>()(
  persist(
    (set) => ({
      enabled: false,
      tierOverride: null,
      setEnabled: (enabled) => set({ enabled: CRM_DEMO_ALLOWED && enabled }),
      setTierOverride: (tierOverride) => set({ tierOverride }),
    }),
    { name: "vxp-crm-demo" },
  ),
)

/** Read outside React (the base query). */
export function isCrmDemoOn(): boolean {
  return CRM_DEMO_ALLOWED && useCrmDemo.getState().enabled
}

export function crmDemoTier(): Exclude<Tier, "F"> | null {
  return isCrmDemoOn() ? useCrmDemo.getState().tierOverride : null
}

/** Same check outside React (event handlers, the base query). */
export function isCrmFeatureOn(feature: CrmFeature): boolean {
  return CRM_LIVE[feature] || isCrmDemoOn()
}

/** A feature can be used when its backend is live, or in demo mode. */
export function useCrmFeature(feature: CrmFeature): boolean {
  const demo = useCrmDemo((s) => s.enabled)
  return CRM_LIVE[feature] || (CRM_DEMO_ALLOWED && demo)
}

/** The tier the CRM screens should render for (demo "view as" wins). */
export function useCrmTier(realTier: Tier): Tier {
  const demo = useCrmDemo((s) => s.enabled)
  const override = useCrmDemo((s) => s.tierOverride)
  return CRM_DEMO_ALLOWED && demo && override ? override : realTier
}
