import type { Metadata } from "next"
import { Suspense } from "react"
import { PropertiesPage } from "@/components/pages/properties-page"

export const metadata: Metadata = {
  title: "Global Properties | VXP",
  description: "Browse international properties listed on VXP.",
}

export default function GlobalPropertiesPage() {
  return (
    <Suspense fallback={null}>
      <PropertiesPage segment="Global" />
    </Suspense>
  )
}
