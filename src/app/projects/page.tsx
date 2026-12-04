import type { Metadata } from "next"
import { Suspense } from "react"
import { ProjectsPage } from "@/components/pages/projects-page"

export const metadata: Metadata = {
  title: "Developer Projects | VXP",
  description: "Explore promoted developer projects, towers and inventory on VXP.",
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectsPage />
    </Suspense>
  )
}
