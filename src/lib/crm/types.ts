/**
 * CRM shapes from CRM-API-SPEC-FOR-AMAAN.md (20 Dec 2026). The real backend
 * and the in-browser demo stand-in (src/lib/crm/mock) both follow these, so
 * screens don't change when an endpoint goes live.
 */
import type { LeadChannel, LeadDelivery, MercuryStatus } from "@/store/api/leadsApi"

export type Priority = "low" | "medium" | "high"
export type TagColor = "gray" | "red" | "orange" | "amber" | "green" | "teal" | "blue" | "purple"
export const TAG_COLORS: TagColor[] = ["gray", "red", "orange", "amber", "green", "teal", "blue", "purple"]
export type StageType = "open" | "won" | "lost"
export type FollowUpFilter = "overdue" | "today" | "upcoming" | "none"
export type CrmSort = "newest" | "oldest" | "follow_up" | "priority" | "last_activity"
export type TeamRole = "owner" | "manager" | "agent"

/** A CRM lead row with every Phase 2/3 property (spec §2.1, A4). */
export type CrmLeadFull = {
  _id: string
  channel: LeadChannel
  delivery: LeadDelivery
  mercuryStatus: MercuryStatus
  stageId: string | null
  message: string | null
  preferredTime: string | null
  createdAt: string
  updatedAt: string
  /** Spec §19. */
  source?: "listing_page" | "project_page" | "search" | "featured_ad"
  listing: { _id: string; title: string; city: string; slug: string } | null
  project: { _id: string; name: string; city: string; locality: string } | null
  unit?: { _id: string; unitNumber: string; bhk: number } | null
  /** null for undelivered leads (BR-25). */
  buyer: { _id: string; name: string; mobile: string } | null
  followUpAt: string | null
  followUpNote: string | null
  priority: Priority | null
  tagIds: string[]
  customFields: Record<string, CustomFieldValue>
  assigneeId: string | null
  coBroker?: { userId: string; name: string } | null
  firstContactAt: string | null
  lastActivityAt: string
  openTaskCount: number
}

export type CustomFieldValue = string | number | boolean | string[] | null

export type CrmLeadPatch = Partial<{
  followUpAt: string | null
  followUpNote: string | null
  priority: Priority | null
  tagIds: string[]
  customFields: Record<string, CustomFieldValue>
  assigneeId: string | null
}>

export type CrmLeadQuery = {
  delivery?: LeadDelivery
  channel?: LeadChannel
  status?: MercuryStatus
  stageId?: string
  listingId?: string
  projectId?: string
  q?: string
  tagIds?: string
  priority?: string
  followUp?: FollowUpFilter
  assigneeId?: string
  hasOpenTasks?: boolean
  sort?: CrmSort
  cursor?: string
  limit?: number
}

export type CrmSummaryFull = {
  byMercuryStatus: { status: MercuryStatus; count: number }[]
  byStage: { stageId: string; count: number }[]
  undeliveredCount: number
  byChannel?: { channel: LeadChannel; count: number }[]
  followUps?: { overdue: number; today: number; upcoming: number }
  tasks?: { open: number; overdue: number }
}

export type CrmStageFull = { _id: string; name: string; color: TagColor; type: StageType; order: number; leadCount?: number }

export type CrmTask = { _id: string; leadId: string; title: string; dueAt: string | null; doneAt: string | null; createdBy: string; createdAt: string }
export type CrmTaskWithLead = CrmTask & { lead: { _id: string; buyerName: string | null; listingTitle: string | null } }

export type CrmTag = { _id: string; name: string; color: TagColor; leadCount?: number }

export type CrmFieldType = "text" | "number" | "date" | "select" | "multiselect" | "boolean"
export type CrmField = { _id: string; key: string; label: string; type: CrmFieldType; options?: string[]; required: boolean; order: number }

export type CrmView = { _id: string; name: string; filters: CrmLeadQuery; sort: CrmSort; shared: boolean; ownerUserId: string }

export type ReplyTemplate = { _id: string; name: string; kind: "whatsapp" | "script"; body: string }
export const TEMPLATE_PLACEHOLDERS = ["buyerName", "listingTitle", "projectName", "sellerName", "preferredTime"] as const

export type RuleTriggerType = "lead_created" | "stage_changed" | "status_changed" | "call_completed" | "no_activity" | "follow_up_overdue"
export type RuleConditionOp = "eq" | "neq" | "in" | "not_in" | "contains" | "empty" | "not_empty"
export type RuleActionType =
  | "move_stage"
  | "set_status"
  | "add_tags"
  | "remove_tags"
  | "set_priority"
  | "set_follow_up"
  | "add_task"
  | "assign"
  | "notify"
export type CrmRule = {
  _id: string
  name: string
  enabled: boolean
  trigger: { type: RuleTriggerType; stageId?: string; status?: MercuryStatus; days?: number }
  conditions: { field: string; op: RuleConditionOp; value?: unknown }[]
  actions: { type: RuleActionType; value?: unknown }[]
  runCount: number
  lastRunAt: string | null
}
export type CrmRuleRun = { _id: string; ruleId: string; leadId: string; trigger: RuleTriggerType; actionsApplied: string[]; status: "ok" | "skipped" | "error"; error?: string; at: string }

export type TeamMember = {
  _id: string
  userId: string
  name: string
  mobileMasked: string
  role: TeamRole
  status: "active" | "disabled"
  assignedOpenLeads: number
}
export type TeamInvite = {
  _id: string
  name: string
  destinationMasked: string
  role: Exclude<TeamRole, "owner">
  status: "pending" | "accepted" | "revoked" | "expired"
  expiresAt: string
  /** Demo mode only — the real API never returns the token (it's sent to the invitee). */
  demoJoinToken?: string
}
export type CrmAccount = { sellerAccountId: string; sellerName: string; tier: "mercury" | "jupiter" | "venus"; role: TeamRole }

export type CrmSettings = {
  assignmentMode: "manual" | "round_robin"
  reminderChannels: { inApp: boolean; email: boolean; whatsapp: boolean }
  reminderLeadMinutes: number
  staleLeadDays: number
}

export type CrmAnalytics = {
  range: { from: string; to: string }
  totals: { leads: number; delivered: number; undelivered: number; won: number; lost: number }
  funnel: { key: string; label: string; count: number; pctOfTotal: number }[]
  timeInStage: { key: string; label: string; avgHours: number }[]
  responseTime: { medianMinutes: number | null; within1hPct: number; noResponseCount: number }
  byChannel: { channel: LeadChannel; count: number }[]
  bySource: {
    listings: { _id: string; title: string; count: number; won: number }[]
    projects: { _id: string; name: string; count: number; won: number }[]
    ads: { _id: string; product: string; count: number }[]
  }
  series: { date: string; count: number }[]
}

export type ChatThread = {
  _id: string
  leadId: string
  /** Which side the caller is on in this thread (a member can be both a buyer and a seller). */
  side: "buyer" | "seller"
  /** The other side's display name (buyer sees the seller, seller sees the buyer). */
  counterpartName: string
  lead: { listingTitle: string | null; projectName: string | null }
  lastMessage: { text: string; at: string; mine: boolean } | null
  unread: number
}
export type ChatMessage = { _id: string; threadId: string; mine: boolean; senderName: string; text: string; createdAt: string }

export type BuyerEnquiry = {
  leadId: string
  listing: { _id: string; slug: string; title: string; city: string; cover: string | null; price: number } | null
  project?: { _id: string; name: string; city: string; locality: string } | null
  channel: LeadChannel
  createdAt: string
  buyerStatus: string
}

export type MyProject = {
  _id: string
  name: string
  city: string
  locality: string
  status: string
  description: string | null
  towerCount: number
  unitCount: number
  unitsByStatus: { available: number; blocked: number; sold: number }
  priceMinPaise: number | null
  priceMaxPaise: number | null
  createdAt: string
}

export type BulkAction = "move_stage" | "set_status" | "add_tags" | "remove_tags" | "set_priority" | "assign" | "set_follow_up"
