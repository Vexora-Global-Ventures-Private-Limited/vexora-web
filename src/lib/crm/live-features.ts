/**
 * Which CRM backend features are live on the real API. Spec:
 * CRM-API-SPEC-FOR-AMAAN.md §13. When Amaan ships one, flip it to true —
 * the screens then call the real endpoint instead of showing "Coming soon"
 * (demo mode keeps using the in-browser stand-in either way).
 */
export const CRM_LIVE = {
  // Part A — already live.
  leads: true,
  pipeline: true,
  buyerEnquiries: true, // GET /users/me/enquiries, built 6 Dec 2026
  // Part B / C / D — not live yet.
  projectsMine: true, // B4 — live 26 Dec 2026
  summaryExtras: false, // A5: byChannel, followUps, tasks
  leadProps: false, // C1: PATCH /crm/leads/:id (follow-up, priority, tags)
  tasks: false, // C3
  tags: false, // C4
  search: false, // C5
  callLog: false, // C6
  customStages: false, // C7
  projectEnquiries: false, // C8
  customFields: false, // D1
  views: false, // D2
  replyTemplates: false, // D3
  rules: false, // D4
  team: false, // D5
  coBroker: false, // D6
  bulk: false, // D7
  exportCsv: false, // D8
  analytics: false, // D9
  chat: false, // D10
  leadSource: false, // §19: source / adId on POST /leads
  callConnectMode: false, // §18 option A ("we call you both")
} as const

export type CrmFeature = keyof typeof CRM_LIVE

/** Spec section per feature, for "Coming soon" notes. */
export const CRM_SPEC_REF: Record<CrmFeature, string> = {
  leads: "A1–A4",
  pipeline: "A5–A8",
  buyerEnquiries: "A9",
  projectsMine: "B4",
  summaryExtras: "A5",
  leadProps: "C1",
  tasks: "C3",
  tags: "C4",
  search: "C5",
  callLog: "C6",
  customStages: "C7",
  projectEnquiries: "C8",
  customFields: "D1",
  views: "D2",
  replyTemplates: "D3",
  rules: "D4",
  team: "D5",
  coBroker: "D6",
  bulk: "D7",
  exportCsv: "D8",
  analytics: "D9",
  chat: "D10",
  leadSource: "§19",
  callConnectMode: "§18",
}
