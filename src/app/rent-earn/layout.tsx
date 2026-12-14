import type { Metadata } from "next"

// The page itself is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Rent & Earn — Coming Soon | VXP",
  description: "List a property for rent and earn steady rental income. Coming soon on VXP.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
