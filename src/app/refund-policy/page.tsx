import type { Metadata } from "next"
import { LegalPage, legalMetadata } from "@/components/legal/legal-page"
import { LEGAL_DOCS } from "@/content/legal"

const doc = LEGAL_DOCS["refund-policy"]

export const metadata: Metadata = legalMetadata(doc)

export default function Page() {
  return <LegalPage doc={doc} />
}
