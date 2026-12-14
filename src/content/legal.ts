/**
 * Legal and company pages. The text MUST come from the client (or their
 * lawyer) — never write legal wording ourselves. Until a page's `sections`
 * are filled in, it shows a "being finalised" notice and is kept out of
 * search engines (noindex).
 *
 * To publish a page: fill `sections` with the client's text and set
 * `lastUpdated` (YYYY-MM-DD).
 */
export type LegalSection = { heading?: string; paragraphs: string[] }

export type LegalDoc = {
  title: string
  /** One-line summary for search results / link previews. */
  summary: string
  lastUpdated: string | null
  sections: LegalSection[]
}

export type LegalSlug = "terms" | "privacy" | "refund-policy" | "about" | "contact" | "help"

export const LEGAL_DOCS: Record<LegalSlug, LegalDoc> = {
  terms: { title: "Terms of Use", summary: "The terms for using VXP.", lastUpdated: null, sections: [] },
  privacy: { title: "Privacy Policy", summary: "How VXP collects, uses and protects your data.", lastUpdated: null, sections: [] },
  "refund-policy": { title: "Refund Policy", summary: "How refunds work on VXP.", lastUpdated: null, sections: [] },
  about: { title: "About VXP", summary: "About VXP.", lastUpdated: null, sections: [] },
  contact: { title: "Contact", summary: "How to reach the VXP team.", lastUpdated: null, sections: [] },
  help: { title: "Help", summary: "Answers to common questions about VXP.", lastUpdated: null, sections: [] },
}

export function isPublished(doc: LegalDoc): boolean {
  return doc.sections.length > 0
}
