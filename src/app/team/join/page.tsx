import { Suspense } from "react"
import type { Metadata } from "next"
import { TeamJoinPage } from "@/components/crm/pro/team-join-page"

export const metadata: Metadata = { title: "Join a team | VXP", robots: { index: false, follow: false } }

export default function Page() {
  return (
    <Suspense>
      <TeamJoinPage />
    </Suspense>
  )
}
