import type { Metadata } from "next"
import { Suspense } from "react"
import { PropertiesPage } from "@/components/pages/properties-page"

export const metadata: Metadata = {
  title: "Commercial Properties for Sale & Rent | VXP",
  description: "Browse verified commercial properties — offices, shops and more — listed on VXP.",
}

export default function CommercialPage() {
  return (
    <Suspense fallback={null}>
      <PropertiesPage segment="Commercial" />
    </Suspense>
  )
}
