import type { Metadata } from "next"
import { Suspense } from "react"
import { PropertiesPage } from "@/components/pages/properties-page"

export const metadata: Metadata = {
  title: "Properties for Sale & Rent Across India | VXP",
  description: "Search verified properties for sale and rent across India on VXP — filter by city, type, BHK and price.",
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PropertiesPage />
    </Suspense>
  )
}
