import type { CrmStage, Lead, LeadActivity, LeadChannel, LeadDelivery, MercuryStatus } from "@/store/api/leadsApi"
import type { CustomFieldValue, Priority, TagColor } from "@/lib/crm/types"

/**
 * One CRM row, flattened for display. GET /crm/leads enriches each lead with
 * its listing (title + city, always) and — for DELIVERED leads only — the
 * buyer's real name + phone (BR-35: an undelivered lead's buyer is never
 * even queried server-side). The exact enrichment key names aren't in the
 * docs/spec, so every accessor below tries the plausible shapes and falls
 * back to null rather than inventing a buyer.
 */
export type CrmLeadRow = {
  id: string
  listingId: string
  listingTitle: string | null
  listingCity: string | null
  listingSlug: string | null
  buyerName: string | null
  buyerPhone: string | null
  channel: LeadChannel
  delivery: LeadDelivery
  status: MercuryStatus
  stageId: string | null
  message: string | null
  preferredTime: string | null
  createdAt: string
  // Phase 2/3 properties (CRM spec §2.1) — empty until the backend sends them.
  projectId: string | null
  projectName: string | null
  followUpAt: string | null
  followUpNote: string | null
  priority: Priority | null
  tagIds: string[]
  assigneeId: string | null
  openTaskCount: number
  customFields: Record<string, CustomFieldValue>
  coBrokerName: string | null
}

type Loose = Record<string, unknown>

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null)
const obj = (v: unknown): Loose | null => (v && typeof v === "object" ? (v as Loose) : null)

export function toCrmLeadRow(lead: Lead): CrmLeadRow {
  const raw = lead as Loose
  const listing = obj(raw.listing) ?? obj(raw.listingId)
  const buyer = obj(raw.buyer) ?? obj(raw.buyerId)
  const buyerProfile = obj(buyer?.profile)
  return {
    id: String(raw._id ?? raw.id ?? ""),
    listingId: str(raw.listingId) ?? str(listing?._id) ?? str(listing?.id) ?? "",
    listingTitle: str(raw.listingTitle) ?? str(listing?.title),
    listingCity: str(raw.listingCity) ?? str(listing?.city),
    listingSlug: str(raw.listingSlug) ?? str(listing?.slug),
    buyerName:
      str(raw.buyerName) ?? str(buyer?.fullName) ?? str(buyer?.name) ?? str(buyerProfile?.fullName),
    buyerPhone: str(raw.buyerMobile) ?? str(raw.buyerPhone) ?? str(buyer?.mobile) ?? str(buyer?.phone),
    channel: lead.channel,
    delivery: lead.delivery,
    status: lead.mercuryStatus ?? "new",
    // A4 renamed crmStageId → stageId on list rows; GET /leads/{id} may still send the old name.
    stageId: str(raw.stageId) ?? str(raw.crmStageId),
    message: str(lead.message),
    preferredTime: str(lead.preferredTime),
    createdAt: lead.createdAt,
    projectId: str(raw.projectId) ?? str(obj(raw.project)?._id),
    projectName: str(obj(raw.project)?.name),
    followUpAt: str(raw.followUpAt),
    followUpNote: str(raw.followUpNote),
    priority: raw.priority === "low" || raw.priority === "medium" || raw.priority === "high" ? raw.priority : null,
    tagIds: Array.isArray(raw.tagIds) ? (raw.tagIds as unknown[]).filter((t): t is string => typeof t === "string") : [],
    assigneeId: str(raw.assigneeId),
    openTaskCount: typeof raw.openTaskCount === "number" ? raw.openTaskCount : 0,
    customFields: (obj(raw.customFields) ?? {}) as Record<string, CustomFieldValue>,
    coBrokerName: str(obj(raw.coBroker)?.name),
  }
}

export const PRIORITY_LABEL: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" }
export const PRIORITY_TONE: Record<Priority, "danger" | "warning" | "neutral"> = { high: "danger", medium: "warning", low: "neutral" }

/** Tailwind classes per tag / stage colour key (spec §2.2). */
export const TAG_CLASS: Record<TagColor, string> = {
  gray: "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  red: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
  orange: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/50 dark:text-orange-300",
  amber: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300",
  green: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  teal: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900/60 dark:bg-teal-950/50 dark:text-teal-300",
  blue: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-300",
  purple: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/50 dark:text-violet-300",
}

/** "Due today", "Overdue · 2h", "In 3 days"… for a follow-up date. */
export function followUpLabel(iso: string | null): { text: string; tone: "danger" | "warning" | "info" } | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const now = Date.now()
  const today = new Date()
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime()
  if (t < now) return { text: `Overdue · ${timeAgo(iso).replace(" ago", "")}`, tone: "danger" }
  if (t < endOfToday)
    return { text: `Today ${new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`, tone: "warning" }
  const days = Math.ceil((t - endOfToday) / 86_400_000)
  return { text: days <= 1 ? "Tomorrow" : `In ${days} days`, tone: "info" }
}

const fmtDuration = (sec: unknown) => {
  const s = Number(sec)
  if (!Number.isFinite(s)) return ""
  return `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s`
}

/** Human text for a timeline row, for every activity type in the spec (§2.1). */
export function describeActivity(a: LeadActivity): { title: string; detail?: string; kind: "note" | "system" | "call" | "change" } {
  const p = (a.payload ?? {}) as Record<string, unknown>
  const s = (v: unknown) => (v == null || v === "" ? "—" : Array.isArray(v) ? v.join(", ") : String(v))
  switch (a.type) {
    case "note":
      return { title: a.note ?? s(p.note), kind: "note" }
    case "created":
      return { title: "Lead received", kind: "system" }
    case "status_changed":
    case "stage_changed":
      return { title: `Moved ${p.from ? `from ${s(p.from)} ` : ""}to ${s(p.to)}`, kind: "change" }
    case "call_completed":
      return {
        title: p.status === "answered" ? `Call answered · ${fmtDuration(p.durationSec)}` : `Call ${s(p.status)}`,
        kind: "call",
      }
    case "whatsapp_opened":
      return { title: "WhatsApp reply opened", kind: "change" }
    case "follow_up_set":
      return {
        title: p.followUpAt ? `Follow-up set for ${new Date(String(p.followUpAt)).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "Follow-up cleared",
        detail: p.followUpNote ? s(p.followUpNote) : undefined,
        kind: "change",
      }
    case "priority_changed":
      return { title: `Priority ${p.to ? `set to ${s(p.to)}` : "cleared"}`, kind: "change" }
    case "tags_changed": {
      const added = (p.added as unknown[]) ?? []
      const removed = (p.removed as unknown[]) ?? []
      return { title: [added.length ? `Tagged ${s(added)}` : "", removed.length ? `Removed ${s(removed)}` : ""].filter(Boolean).join(" · ") || "Tags changed", kind: "change" }
    }
    case "task_added":
      return { title: `Task added: ${s(p.title)}`, kind: "change" }
    case "task_done":
      return { title: `Task done: ${s(p.title)}`, kind: "change" }
    case "field_changed":
      return { title: `${s(p.label ?? p.key)}: ${s(p.to)}`, kind: "change" }
    case "assigned":
      return { title: p.toMemberId ? "Assigned to a team member" : "Unassigned", kind: "change" }
    case "co_broker_added":
      return { title: "Co-broker added", kind: "change" }
    case "co_broker_removed":
      return { title: "Co-broker removed", kind: "change" }
    case "rule_applied":
      return { title: `Automation: ${s(p.ruleName)}`, detail: s(p.action).replace(/_/g, " "), kind: "system" }
    case "released":
      return { title: "Unlocked after renewal", kind: "system" }
    default:
      return { title: a.note ?? s(p.note) ?? a.type ?? "Activity", kind: "system" }
  }
}

export const CHANNEL_LABEL: Record<LeadChannel, string> = {
  whatsapp: "WhatsApp",
  call: "Call",
  callback: "Callback request",
  site_visit: "Site visit",
  enquiry_form: "Enquiry form",
}

export const CHANNELS = Object.keys(CHANNEL_LABEL) as LeadChannel[]

export const MERCURY_STATUS_LABEL: Record<MercuryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  visit_scheduled: "Visit scheduled",
  negotiating: "Negotiating",
  closed: "Closed",
}

export const MERCURY_STATUSES = Object.keys(MERCURY_STATUS_LABEL) as MercuryStatus[]

export const MERCURY_STATUS_TONE: Record<MercuryStatus, "success" | "warning" | "info" | "neutral"> = {
  new: "info",
  contacted: "info",
  visit_scheduled: "warning",
  negotiating: "warning",
  closed: "success",
}

/** Stage tone by position on the board: last ("Lost") red, second-last ("Won") green. */
export function stageTone(stage: CrmStage | undefined, stages: CrmStage[]): "success" | "warning" | "danger" | "info" | "neutral" {
  if (!stage) return "neutral"
  const name = stage.name.toLowerCase()
  if (name === "lost") return "danger"
  if (name === "won" || name === "closed" || name === "booking") return "success"
  const index = stages.findIndex((s) => s._id === stage._id)
  return index <= 1 ? "info" : "warning"
}

/** A lead with no stage yet sits in the board's first column (New). */
export function stageOf(row: CrmLeadRow, stages: CrmStage[]): CrmStage | undefined {
  return stages.find((s) => s._id === row.stageId) ?? stages[0]
}

export function sortStages(stages: CrmStage[]): CrmStage[] {
  return [...stages].sort((a, b) => (Number(a.order ?? 0) || 0) - (Number(b.order ?? 0) || 0))
}

export function listingLabel(row: CrmLeadRow): string {
  if (row.listingTitle) return row.listingCity ? `${row.listingTitle} · ${row.listingCity}` : row.listingTitle
  return `Listing ${row.listingId.slice(-6)}`
}

/** "just now", "12 min ago", "5h ago", "3d ago", else a date. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const minutes = Math.round((Date.now() - then) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}
