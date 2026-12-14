import type { Metadata } from "next"
import { Suspense } from "react"
import { MembershipPage } from "@/components/pages/membership-page"

export const metadata: Metadata = {
  title: "Membership Plans — Mercury, Jupiter & Venus | VXP",
  description: "Compare VXP membership plans for owners, brokers and developers: listings, CRM, verified badges and leads.",
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembershipPage />
    </Suspense>
  )
}
