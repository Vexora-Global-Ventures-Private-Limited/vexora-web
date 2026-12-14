import type { Metadata } from "next"
import { Suspense } from "react"
import { PropertiesPage } from "@/components/pages/properties-page"

export const metadata: Metadata = {
  title: "Land & Luxury Villas | VXP",
  description: "Browse land parcels and luxury villas listed on VXP.",
}

export default function LandLuxuryVillasPage() {
  return (
    <Suspense fallback={null}>
      <PropertiesPage segment="Land & Luxury Villa" />
    </Suspense>
  )
}
