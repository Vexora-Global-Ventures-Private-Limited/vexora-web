import type { Metadata } from "next"

// The page itself is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Smart Pool — Coming Soon | VXP",
  description: "AI-driven matchmaking that pairs developer projects with the right investors and lending partners. Coming soon on VXP.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
