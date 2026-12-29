/**
 * In-browser stand-in for the CRM backend (demo mode only). Implements
 * CRM-API-SPEC-FOR-AMAAN.md routes, shapes, limits and error codes against a
 * sample database kept in this browser's localStorage. Nothing here ever
 * reaches the real API.
 */
import type { LeadChannel, MercuryStatus } from "@/store/api/leadsApi"
import type { Tier } from "@/lib/nav-store"
import {
  TAG_COLORS,
  TEMPLATE_PLACEHOLDERS,
  type CrmAnalytics,
  type CrmLeadFull,
  type CrmRule,
  type CrmStageFull,
  type CustomFieldValue,
  type RuleTriggerType,
} from "@/lib/crm/types"
import { createSeed, type MockActivity, type MockDb } from "@/lib/crm/mock/seed"

const STORAGE_KEY = "vxp-crm-mock-v1"
const HOUR = 3_600_000
const DAY = 24 * HOUR

// ── storage ──────────────────────────────────────────────────────────────
let cache: MockDb | null = null

function load(): MockDb {
  if (cache) return cache
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb
      if (parsed?.v === 1) return (cache = parsed)
    }
  } catch {
    // corrupt or blocked storage → fresh seed
  }
  cache = createSeed()
  save()
  return cache
}

function save() {
  try {
    if (cache) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // storage full / private mode — demo still works for this page view
  }
}

export function resetCrmMock() {
  cache = createSeed()
  save()
}

// ── helpers ──────────────────────────────────────────────────────────────
export type MockResult = { status: number; data: unknown }
type Actor = { accountId: string | null; role: "owner" | "manager" | "agent" }
type Req = { method: string; path: string; params: Record<string, string>; body: Record<string, unknown>; tier: Tier; actor: Actor }

/** Demo team account (spec §17): you're an agent in "Skyline Realty". Same sample data, agent's view. */
export const DEMO_TEAM_ACCOUNT = { sellerAccountId: "d3m0team0000000000000001", sellerName: "Skyline Realty", tier: "jupiter" as const, role: "agent" as const }
const isAgent = (a: Actor) => a.accountId === DEMO_TEAM_ACCOUNT.sellerAccountId && a.role === "agent"
/** The demo agent is the seed's first agent (Arjun D.). */
const agentMemberId = (db: MockDb) => db.team.find((m) => m.role === "agent")?._id ?? null
const notForAgents = (a: Actor) => (isAgent(a) ? fail(403, "FORBIDDEN", "Only the owner or a manager can change this") : null)

const ok = (data: unknown, status = 200): MockResult => ({ status, data: typeof data === "string" ? data : { data } })
const fail = (status: number, code: string, message: string, details?: Record<string, unknown>): MockResult => ({
  status,
  data: { error: { code, message, ...(details ? { details } : {}) } },
})
const invalid = (field: string, reason: string, extra?: Record<string, unknown>) =>
  fail(422, "VALIDATION_ERROR", `${field}: ${reason}`, { field, reason, ...extra })

const nowIso = () => new Date().toISOString()
const newId = (db: MockDb) => `d3m0${(db.seq++).toString(16).padStart(20, "0")}`
const isKanban = (tier: Tier) => tier === "J" || tier === "V"
const trimStr = (v: unknown) => (typeof v === "string" ? v.trim() : "")
const sortedStages = (db: MockDb) => [...db.stages].sort((a, b) => a.order - b.order)

function istDayBounds(ms = Date.now()) {
  const d = new Date(ms)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return { start, end: start + DAY }
}

function followUpBucket(l: CrmLeadFull): "overdue" | "today" | "upcoming" | "none" {
  if (!l.followUpAt) return "none"
  const t = new Date(l.followUpAt).getTime()
  const { start, end } = istDayBounds()
  if (t < Date.now()) return "overdue"
  if (t >= start && t < end) return "today"
  return "upcoming"
}

function stageName(db: MockDb, id: string | null) {
  return db.stages.find((s) => s._id === id)?.name ?? null
}

function activity(db: MockDb, leadId: string, type: string, extra: Partial<MockActivity> = {}) {
  const a: MockActivity = { _id: newId(db), leadId, type, actorType: "seller", createdAt: nowIso(), ...extra }
  if (a.actorName === undefined) a.actorName = a.actorType === "system" ? "Automation" : "You"
  db.activities.push(a)
  const lead = db.leads.find((l) => l._id === leadId)
  if (lead) {
    lead.lastActivityAt = a.createdAt
    lead.updatedAt = a.createdAt
    if (!lead.firstContactAt && a.actorType !== "buyer" && type !== "created") lead.firstContactAt = a.createdAt
  }
  return a
}

function findLead(db: MockDb, id: string) {
  return db.leads.find((l) => l._id === id)
}

function withComputed(db: MockDb, l: CrmLeadFull): CrmLeadFull {
  return { ...l, openTaskCount: db.tasks.filter((t) => t.leadId === l._id && !t.doneAt).length }
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const

// ── automation rules (spec D4) ───────────────────────────────────────────
function ruleMatches(db: MockDb, rule: CrmRule, lead: CrmLeadFull): boolean {
  return rule.conditions.every((c) => {
    const actual: unknown = c.field.startsWith("customFields.")
      ? lead.customFields[c.field.slice("customFields.".length)]
      : (lead as unknown as Record<string, unknown>)[c.field === "status" ? "mercuryStatus" : c.field]
    const v = c.value
    switch (c.op) {
      case "eq":
        return actual === v
      case "neq":
        return actual !== v
      case "in":
        return Array.isArray(v) && v.includes(actual)
      case "not_in":
        return Array.isArray(v) && !v.includes(actual)
      case "contains":
        return Array.isArray(actual) && (Array.isArray(v) ? v.some((x) => actual.includes(x)) : actual.includes(v))
      case "empty":
        return actual == null || actual === "" || (Array.isArray(actual) && actual.length === 0)
      case "not_empty":
        return !(actual == null || actual === "" || (Array.isArray(actual) && actual.length === 0))
      default:
        return false
    }
  })
}

function runRules(db: MockDb, lead: CrmLeadFull, trigger: RuleTriggerType, ctx: { stageId?: string; status?: string } = {}) {
  if (lead.delivery === "undelivered") return
  for (const rule of db.rules) {
    if (!rule.enabled || rule.trigger.type !== trigger) continue
    if (trigger === "stage_changed" && rule.trigger.stageId && rule.trigger.stageId !== ctx.stageId) continue
    if (trigger === "status_changed" && rule.trigger.status && rule.trigger.status !== ctx.status) continue
    if (!ruleMatches(db, rule, lead)) {
      db.ruleRuns.push({ _id: newId(db), ruleId: rule._id, leadId: lead._id, trigger, actionsApplied: [], status: "skipped", at: nowIso() })
      continue
    }
    const applied: string[] = []
    for (const a of rule.actions) {
      // Rule actions never trigger other rules (no loops).
      switch (a.type) {
        case "move_stage":
          if (typeof a.value === "string" && db.stages.some((s) => s._id === a.value)) lead.stageId = a.value
          break
        case "set_status":
          lead.mercuryStatus = a.value as MercuryStatus
          break
        case "add_tags":
          lead.tagIds = Array.from(new Set([...lead.tagIds, ...((a.value as string[]) ?? [])])).slice(0, 10)
          break
        case "remove_tags":
          lead.tagIds = lead.tagIds.filter((t) => !((a.value as string[]) ?? []).includes(t))
          break
        case "set_priority":
          lead.priority = a.value as CrmLeadFull["priority"]
          break
        case "set_follow_up": {
          const v = (a.value ?? {}) as { inHours?: number; inDays?: number }
          lead.followUpAt = new Date(Date.now() + (v.inHours ?? 0) * HOUR + (v.inDays ?? 0) * DAY).toISOString()
          break
        }
        case "add_task": {
          const v = (a.value ?? {}) as { title?: string; inHours?: number }
          db.tasks.push({
            _id: newId(db),
            leadId: lead._id,
            title: v.title || "Follow up",
            dueAt: v.inHours ? new Date(Date.now() + v.inHours * HOUR).toISOString() : null,
            doneAt: null,
            createdBy: "rule",
            createdAt: nowIso(),
          })
          break
        }
        case "assign": {
          if (a.value === "round_robin") {
            const agents = db.team.filter((m) => m.role === "agent" && m.status === "active")
            if (agents.length) lead.assigneeId = agents[db.ruleRuns.length % agents.length]._id
          } else if (typeof a.value === "string") lead.assigneeId = a.value
          break
        }
        case "notify":
          break // a real backend sends crm.rule_notify; the demo just logs the run
      }
      applied.push(a.type)
      activity(db, lead._id, "rule_applied", { actorType: "system", payload: { ruleId: rule._id, ruleName: rule.name, action: a.type } })
    }
    rule.runCount += 1
    rule.lastRunAt = nowIso()
    db.ruleRuns.push({ _id: newId(db), ruleId: rule._id, leadId: lead._id, trigger, actionsApplied: applied, status: "ok", at: nowIso() })
  }
  if (db.ruleRuns.length > 500) db.ruleRuns = db.ruleRuns.slice(-500)
}

// ── lead filtering (spec A4 + C5) ────────────────────────────────────────
function filterLeads(db: MockDb, p: Record<string, string>, tier: Tier, actor?: Actor): CrmLeadFull[] {
  let rows = db.leads
  // Agents only ever see leads assigned to them (spec §9, §17).
  if (actor && isAgent(actor)) rows = rows.filter((l) => l.assigneeId === agentMemberId(db))
  if (p.delivery) rows = rows.filter((l) => l.delivery === p.delivery)
  if (p.channel) rows = rows.filter((l) => l.channel === p.channel)
  if (p.status && !isKanban(tier)) rows = rows.filter((l) => l.mercuryStatus === p.status)
  if (p.stageId) rows = rows.filter((l) => l.stageId === p.stageId)
  if (p.listingId) rows = rows.filter((l) => l.listing?._id === p.listingId)
  if (p.projectId) rows = rows.filter((l) => l.project?._id === p.projectId)
  if (p.q && p.q.trim().length >= 2) {
    const q = p.q.trim().toLowerCase()
    rows = rows.filter((l) =>
      [l.buyer?.name, l.buyer?.mobile.slice(-4), l.listing?.title, l.project?.name, l.message].some((s) => s?.toLowerCase().includes(q)),
    )
  }
  if (p.tagIds) {
    const want = p.tagIds.split(",")
    rows = rows.filter((l) => l.tagIds.some((t) => want.includes(t)))
  }
  if (p.priority) {
    const want = p.priority.split(",")
    rows = rows.filter((l) => l.priority && want.includes(l.priority))
  }
  if (p.followUp) rows = rows.filter((l) => followUpBucket(l) === p.followUp)
  if (p.assigneeId === "unassigned") rows = rows.filter((l) => !l.assigneeId)
  else if (p.assigneeId === "me") rows = rows.filter((l) => l.assigneeId === db.team[0]?._id)
  else if (p.assigneeId) rows = rows.filter((l) => l.assigneeId === p.assigneeId)
  if (p.hasOpenTasks === "true") rows = rows.filter((l) => db.tasks.some((t) => t.leadId === l._id && !t.doneAt))

  const sort = p.sort ?? "newest"
  const sorted = [...rows]
  if (sort === "oldest") sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  else if (sort === "follow_up")
    sorted.sort((a, b) => (a.followUpAt ?? "9999").localeCompare(b.followUpAt ?? "9999") || b.createdAt.localeCompare(a.createdAt))
  else if (sort === "priority")
    sorted.sort((a, b) => (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3) || b.createdAt.localeCompare(a.createdAt))
  else if (sort === "last_activity") sorted.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
  else sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return sorted
}

function page<T>(rows: T[], p: Record<string, string>) {
  const limit = Math.min(100, Math.max(1, Number(p.limit) || 25))
  const offset = p.cursor ? Number(atob(p.cursor)) || 0 : 0
  const items = rows.slice(offset, offset + limit)
  const next = offset + limit < rows.length ? btoa(String(offset + limit)) : null
  return { items, nextCursor: next }
}

// ── validation helpers ───────────────────────────────────────────────────
function validateCustomFields(db: MockDb, input: Record<string, unknown>): MockResult | Record<string, CustomFieldValue> {
  const out: Record<string, CustomFieldValue> = {}
  for (const [key, value] of Object.entries(input)) {
    const field = db.fields.find((f) => f.key === key)
    if (!field) return invalid(`customFields.${key}`, "UNKNOWN_FIELD")
    if (value === null) {
      out[key] = null
      continue
    }
    const bad = () => invalid(`customFields.${key}`, `NOT_A_${field.type.toUpperCase()}`)
    switch (field.type) {
      case "text":
        if (typeof value !== "string" || value.length > 200) return bad()
        break
      case "number":
        if (typeof value !== "number" || !Number.isFinite(value)) return bad()
        break
      case "date":
        if (typeof value !== "string" || Number.isNaN(Date.parse(value))) return bad()
        break
      case "boolean":
        if (typeof value !== "boolean") return bad()
        break
      case "select":
        if (typeof value !== "string" || !field.options?.includes(value)) return bad()
        break
      case "multiselect":
        if (!Array.isArray(value) || value.some((v) => !field.options?.includes(v))) return bad()
        break
    }
    out[key] = value as CustomFieldValue
  }
  return out
}

function renderTemplate(db: MockDb, body: string, lead: CrmLeadFull) {
  const vars: Record<string, string> = {
    buyerName: lead.buyer?.name ?? "there",
    listingTitle: lead.listing?.title ?? lead.project?.name ?? "the property",
    projectName: lead.project?.name ?? "",
    sellerName: db.sellerName,
    preferredTime: lead.preferredTime
      ? new Date(lead.preferredTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
      : "",
  }
  return body.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? "")
}

function unknownPlaceholders(body: string) {
  return Array.from(body.matchAll(/\{\{(\w+)\}\}/g))
    .map((m) => m[1])
    .filter((k) => !(TEMPLATE_PLACEHOLDERS as readonly string[]).includes(k))
}

function checkStageRules(stages: CrmStageFull[]) {
  if (stages.length < 3) return "MIN_STAGES"
  if (!(["open", "won", "lost"] as const).every((t) => stages.some((s) => s.type === t))) return "NEED_OPEN_WON_LOST"
  return null
}

// ── analytics (spec D9) ──────────────────────────────────────────────────
function analytics(db: MockDb, tier: Tier, from: string, to: string): CrmAnalytics {
  const fromMs = Date.parse(from)
  const toMs = Date.parse(to) + DAY
  const leads = db.leads.filter((l) => {
    const t = Date.parse(l.createdAt)
    return t >= fromMs && t < toMs
  })
  const stages = sortedStages(db)
  const won = leads.filter((l) => stages.find((s) => s._id === l.stageId)?.type === "won").length
  const lost = leads.filter((l) => stages.find((s) => s._id === l.stageId)?.type === "lost").length
  const total = leads.length || 1
  const funnel = isKanban(tier)
    ? stages
        .filter((s) => s.type !== "lost")
        .map((s, i) => {
          const count = leads.filter((l) => (stages.findIndex((x) => x._id === l.stageId) >= i && stages.find((x) => x._id === l.stageId)?.type !== "lost") || (i === 0 && l.stageId)).length
          return { key: s._id, label: s.name, count, pctOfTotal: Math.round((count / total) * 1000) / 10 }
        })
    : (["new", "contacted", "visit_scheduled", "negotiating", "closed"] as MercuryStatus[]).map((st, i, all) => {
        const count = leads.filter((l) => all.indexOf(l.mercuryStatus) >= i).length
        const label = { new: "New", contacted: "Contacted", visit_scheduled: "Visit scheduled", negotiating: "Negotiating", closed: "Closed" }[st]
        return { key: st, label, count, pctOfTotal: Math.round((count / total) * 1000) / 10 }
      })
  const responseMins = leads
    .filter((l) => l.firstContactAt)
    .map((l) => (Date.parse(l.firstContactAt!) - Date.parse(l.createdAt)) / 60000)
    .sort((a, b) => a - b)
  const median = responseMins.length ? Math.round(responseMins[Math.floor(responseMins.length / 2)]) : null
  const byChannel = (["whatsapp", "call", "callback", "site_visit", "enquiry_form"] as LeadChannel[]).map((channel) => ({
    channel,
    count: leads.filter((l) => l.channel === channel).length,
  }))
  const series: CrmAnalytics["series"] = []
  for (let t = fromMs; t < toMs; t += DAY) {
    const d = new Date(t)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    series.push({ date: key, count: leads.filter((l) => Date.parse(l.createdAt) >= t && Date.parse(l.createdAt) < t + DAY).length })
  }
  return {
    range: { from, to },
    totals: { leads: leads.length, delivered: leads.filter((l) => l.delivery === "delivered").length, undelivered: leads.filter((l) => l.delivery === "undelivered").length, won, lost },
    funnel,
    timeInStage: stages
      .filter((s) => s.type === "open")
      .map((s, i) => ({ key: s._id, label: s.name, avgHours: Math.round((8 + i * 17 + (s.name.length % 5) * 3) * 10) / 10 })),
    responseTime: {
      medianMinutes: median,
      within1hPct: responseMins.length ? Math.round((responseMins.filter((m) => m <= 60).length / responseMins.length) * 1000) / 10 : 0,
      noResponseCount: leads.filter((l) => !l.firstContactAt && l.delivery === "delivered").length,
    },
    byChannel,
    bySource: {
      listings: db.listings
        .map((x) => ({ _id: x._id, title: x.title, count: leads.filter((l) => l.listing?._id === x._id).length, won: leads.filter((l) => l.listing?._id === x._id && stages.find((s) => s._id === l.stageId)?.type === "won").length }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count),
      projects: db.projects
        .map((x) => ({ _id: x._id, name: x.name, count: leads.filter((l) => l.project?._id === x._id).length, won: leads.filter((l) => l.project?._id === x._id && stages.find((s) => s._id === l.stageId)?.type === "won").length }))
        .filter((x) => x.count > 0),
      ads: [{ _id: "demo-ad-1", product: "banner", count: Math.max(1, Math.round(leads.length / 9)) }],
    },
    series,
  }
}

// ── router ───────────────────────────────────────────────────────────────
type Handler = (db: MockDb, req: Req, m: string[]) => MockResult
const routes: [string, RegExp, Handler][] = []
const on = (method: string, pattern: string, handler: Handler) =>
  routes.push([method, new RegExp(`^${pattern.replace(/:\w+/g, "([^/]+)")}$`), handler])

/** Every route the stand-in answers in demo mode (also used to decide what to intercept). */
export const CRM_MOCK_PREFIXES = ["/api/v1/crm/", "/api/v1/leads", "/api/v1/chat/", "/api/v1/users/me/enquiries", "/api/v1/projects/mine"]

// Part A + C8 — leads
on("POST", "/api/v1/leads", (db, { body }) => {
  const channel = body.channel as LeadChannel
  if (!["whatsapp", "call", "callback", "site_visit", "enquiry_form"].includes(channel)) return invalid("channel", "INVALID")
  if (!!body.listingId === !!body.projectId) return invalid("listingId", "EXACTLY_ONE_OF_LISTING_OR_PROJECT")
  if (body.unitId && !body.projectId) return invalid("unitId", "ONLY_WITH_PROJECT")
  if (body.source && !["listing_page", "project_page", "search", "featured_ad"].includes(String(body.source))) return invalid("source", "INVALID")
  if (typeof body.message === "string" && body.message.length > 2000) return invalid("message", "TOO_LONG")
  // Same rules as the live backend (26 Dec): preferredTime between now and +60 days.
  if (body.preferredTime !== undefined) {
    const t = Date.parse(String(body.preferredTime))
    if (Number.isNaN(t) || t < Date.now() - 60_000 || t > Date.now() + 60 * DAY) return invalid("preferredTime", "PREFERRED_TIME_RANGE")
  }
  // Repeat-lead protection (B1): same listing/project + channel within 24 h → the original lead, 200.
  const target = String(body.listingId ?? body.projectId)
  const repeat = db.enquiries.find(
    (e) => (e.listing?._id === target || e.project?._id === target) && e.channel === channel && Date.now() - Date.parse(e.createdAt) < DAY,
  )
  if (repeat) return ok({ lead: { id: repeat.leadId, channel, delivery: "delivered" }, whatsappUrl: null, quotaRemaining: null, deduplicated: true })
  const project = body.projectId ? db.projects.find((p) => p._id === body.projectId) : null
  const listing = body.listingId ? db.listings.find((l) => l._id === body.listingId) : null
  const leadId = newId(db)
  db.enquiries.unshift({
    leadId,
    listing: listing
      ? { _id: listing._id, slug: listing.slug, title: listing.title, city: listing.city, cover: null, price: 0 }
      : body.listingId
        ? { _id: String(body.listingId), slug: "", title: "Listing", city: "", cover: null, price: 0 }
        : null,
    project: project ? { _id: project._id, name: project.name, city: project.city, locality: project.locality } : body.projectId ? { _id: String(body.projectId), name: "Project", city: "", locality: "" } : null,
    channel,
    createdAt: nowIso(),
    buyerStatus: "new",
  })
  const title = listing?.title ?? project?.name ?? "this property"
  return ok(
    {
      lead: { id: leadId, channel, delivery: "delivered" },
      whatsappUrl: channel === "whatsapp" ? `https://wa.me/919000000000?text=${encodeURIComponent(`Hi, I'm interested in ${title} (via VXP)`)}` : null,
      quotaRemaining: null,
    },
    201,
  )
})

on("GET", "/api/v1/leads/:id", (db, _r, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  return ok({
    lead: { ...withComputed(db, lead), listingId: lead.listing?._id ?? null, projectId: lead.project?._id ?? null },
    activities: db.activities.filter((a) => a.leadId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  })
})

on("POST", "/api/v1/leads/:id/call", (db, _r, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "INVALID_STATE_TRANSITION", "Masked calls are only for delivered leads")
  // Demo: pretend the call happened and Exotel's webhook arrived (spec C6).
  activity(db, id, "call_completed", { actorType: "system", payload: { durationSec: 95 + Math.floor(Math.random() * 300), status: "answered" } })
  runRules(db, lead, "call_completed")
  return ok({ virtualNumber: "+91 80 4718 2290", expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), provider: "mock" })
})

on("GET", "/api/v1/crm/leads", (db, { params, tier, actor }) => {
  if (params.q && params.q.trim().length > 0 && params.q.trim().length < 2) return invalid("q", "MIN_2_CHARS")
  const { items, nextCursor } = page(filterLeads(db, params, tier, actor), params)
  return ok({ leads: items.map((l) => ({ ...withComputed(db, l), listingId: l.listing?._id ?? null })), nextCursor })
})

on("GET", "/api/v1/crm/summary", (db, { actor }) => {
  const leads = isAgent(actor) ? db.leads.filter((l) => l.assigneeId === agentMemberId(db)) : db.leads
  const delivered = leads.filter((l) => l.delivery === "delivered")
  const openTasks = db.tasks.filter((t) => !t.doneAt)
  return ok({
    byMercuryStatus: (["new", "contacted", "visit_scheduled", "negotiating", "closed"] as MercuryStatus[]).map((status) => ({
      status,
      count: delivered.filter((l) => l.mercuryStatus === status).length,
    })),
    byStage: sortedStages(db).map((s) => ({ stageId: s._id, count: delivered.filter((l) => l.stageId === s._id).length })),
    undeliveredCount: leads.length - delivered.length,
    byChannel: (["whatsapp", "call", "callback", "site_visit", "enquiry_form"] as LeadChannel[]).map((channel) => ({ channel, count: leads.filter((l) => l.channel === channel).length })),
    followUps: {
      overdue: delivered.filter((l) => followUpBucket(l) === "overdue").length,
      today: delivered.filter((l) => followUpBucket(l) === "today").length,
      upcoming: delivered.filter((l) => followUpBucket(l) === "upcoming").length,
    },
    tasks: {
      open: openTasks.length,
      overdue: openTasks.filter((t) => t.dueAt && Date.parse(t.dueAt) < Date.now()).length,
    },
  })
})

on("PATCH", "/api/v1/crm/leads/:id/status", (db, { body, tier }, [id]) => {
  if (isKanban(tier)) return fail(403, "TIER_NOT_ALLOWED", "Statuses are for Mercury", { requiredTiers: ["mercury"] })
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const status = body.status as MercuryStatus
  if (!["new", "contacted", "visit_scheduled", "negotiating", "closed"].includes(status)) return invalid("status", "INVALID")
  const from = lead.mercuryStatus
  lead.mercuryStatus = status
  activity(db, id, "status_changed", { payload: { from, to: status } })
  runRules(db, lead, "status_changed", { status })
  save()
  return ok({ status })
})

on("PATCH", "/api/v1/crm/leads/:id/stage", (db, { body, tier }, [id]) => {
  if (!isKanban(tier)) return fail(403, "TIER_NOT_ALLOWED", "The board is for Jupiter and Venus", { requiredTiers: ["jupiter", "venus"] })
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const stage = db.stages.find((s) => s._id === body.stageId)
  if (!stage) return fail(409, "INVALID_STATE_TRANSITION", "That stage isn't on your board")
  if (stage.type === "won") {
    const missing = db.fields.filter((f) => f.required && (lead.customFields[f.key] == null || lead.customFields[f.key] === ""))
    if (missing.length)
      return fail(422, "VALIDATION_ERROR", "Fill the required fields before marking it won", { field: "customFields", reason: "REQUIRED_FIELDS", fields: missing.map((f) => f.label) })
  }
  const from = stageName(db, lead.stageId)
  lead.stageId = stage._id
  activity(db, id, "stage_changed", { payload: { from, to: stage.name } })
  runRules(db, lead, "stage_changed", { stageId: stage._id })
  save()
  return ok({ stageId: stage._id })
})

on("POST", "/api/v1/crm/leads/:id/activities", (db, { body }, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const note = trimStr(body.note)
  if (!note) return invalid("note", "REQUIRED")
  if (note.length > 1000) return invalid("note", "TOO_LONG")
  const a = activity(db, id, "note", { note, payload: { note } })
  save()
  return ok(a, 201)
})

// C1 — lead properties
on("PATCH", "/api/v1/crm/leads/:id", (db, { body }, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  if ("followUpAt" in body) {
    const v = body.followUpAt
    if (v !== null) {
      const t = Date.parse(String(v))
      if (Number.isNaN(t) || t < Date.now() - DAY || t > Date.now() + 365 * DAY) return invalid("followUpAt", "OUT_OF_RANGE")
    }
    lead.followUpAt = v === null ? null : new Date(String(v)).toISOString()
    activity(db, id, "follow_up_set", { payload: { followUpAt: lead.followUpAt, followUpNote: lead.followUpNote } })
  }
  if ("followUpNote" in body) {
    const v = body.followUpNote === null ? null : trimStr(body.followUpNote)
    if (v && v.length > 200) return invalid("followUpNote", "TOO_LONG")
    lead.followUpNote = v || null
  }
  if ("priority" in body) {
    if (body.priority !== null && !["low", "medium", "high"].includes(String(body.priority))) return invalid("priority", "INVALID")
    const from = lead.priority
    lead.priority = body.priority as CrmLeadFull["priority"]
    activity(db, id, "priority_changed", { payload: { from, to: lead.priority } })
  }
  if ("tagIds" in body) {
    const ids = body.tagIds as string[]
    if (!Array.isArray(ids) || ids.length > 10) return invalid("tagIds", "MAX_10")
    const bad = ids.filter((t) => !db.tags.some((x) => x._id === t))
    if (bad.length) return invalid("tagIds", "UNKNOWN", { badIds: bad })
    const name = (t: string) => db.tags.find((x) => x._id === t)?.name
    const added = ids.filter((t) => !lead.tagIds.includes(t)).map(name)
    const removed = lead.tagIds.filter((t) => !ids.includes(t)).map(name)
    lead.tagIds = Array.from(new Set(ids))
    if (added.length || removed.length) activity(db, id, "tags_changed", { payload: { added, removed } })
  }
  if ("customFields" in body) {
    const res = validateCustomFields(db, (body.customFields ?? {}) as Record<string, unknown>)
    if ("status" in res && "data" in res) return res as MockResult
    for (const [k, v] of Object.entries(res as Record<string, CustomFieldValue>)) {
      const field = db.fields.find((f) => f.key === k)
      const from = lead.customFields[k] ?? null
      if (v === null) delete lead.customFields[k]
      else lead.customFields[k] = v
      activity(db, id, "field_changed", { payload: { key: k, label: field?.label, from, to: v } })
    }
  }
  if ("assigneeId" in body) {
    const v = body.assigneeId as string | null
    if (v !== null && !db.team.some((m) => m._id === v && m.status === "active")) return invalid("assigneeId", "NOT_A_MEMBER")
    const from = lead.assigneeId
    lead.assigneeId = v
    activity(db, id, "assigned", { payload: { fromMemberId: from, toMemberId: v } })
  }
  save()
  return ok(withComputed(db, lead))
})

// C3 — tasks
on("GET", "/api/v1/crm/leads/:id/tasks", (db, _r, [id]) =>
  ok({ tasks: db.tasks.filter((t) => t.leadId === id).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || b.createdAt.localeCompare(a.createdAt)) }),
)
on("POST", "/api/v1/crm/leads/:id/tasks", (db, { body }, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const title = trimStr(body.title)
  if (!title || title.length > 120) return invalid("title", title ? "TOO_LONG" : "REQUIRED")
  if (db.tasks.filter((t) => t.leadId === id && !t.doneAt).length >= 50) return fail(409, "LIMIT_REACHED", "50 open tasks per lead", { limit: 50 })
  const task = { _id: newId(db), leadId: id, title, dueAt: body.dueAt ? new Date(String(body.dueAt)).toISOString() : null, doneAt: null, createdBy: "you", createdAt: nowIso() }
  db.tasks.push(task)
  activity(db, id, "task_added", { payload: { taskId: task._id, title } })
  save()
  return ok(task, 201)
})
on("PATCH", "/api/v1/crm/tasks/:id", (db, { body }, [id]) => {
  const task = db.tasks.find((t) => t._id === id)
  if (!task) return fail(404, "NOT_FOUND", "Task not found")
  if ("title" in body) {
    const title = trimStr(body.title)
    if (!title || title.length > 120) return invalid("title", "INVALID")
    task.title = title
  }
  if ("dueAt" in body) task.dueAt = body.dueAt ? new Date(String(body.dueAt)).toISOString() : null
  if ("done" in body) {
    const done = !!body.done
    if (done && !task.doneAt) activity(db, task.leadId, "task_done", { payload: { taskId: task._id, title: task.title } })
    task.doneAt = done ? task.doneAt ?? nowIso() : null
  }
  save()
  return ok(task)
})
on("DELETE", "/api/v1/crm/tasks/:id", (db, _r, [id]) => {
  db.tasks = db.tasks.filter((t) => t._id !== id)
  save()
  return ok({ deleted: true })
})
on("GET", "/api/v1/crm/tasks", (db, { params }) => {
  const { start, end } = istDayBounds()
  let rows = db.tasks.filter((t) => (params.status === "done" ? !!t.doneAt : !t.doneAt))
  if (params.due === "overdue") rows = rows.filter((t) => t.dueAt && Date.parse(t.dueAt) < Date.now())
  if (params.due === "today") rows = rows.filter((t) => t.dueAt && Date.parse(t.dueAt) >= Math.max(start, Date.now()) && Date.parse(t.dueAt) < end)
  if (params.due === "upcoming") rows = rows.filter((t) => t.dueAt && Date.parse(t.dueAt) >= end)
  if (params.due === "none") rows = rows.filter((t) => !t.dueAt)
  rows = [...rows].sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"))
  const { items, nextCursor } = page(rows, params)
  return ok({
    tasks: items.map((t) => {
      const l = findLead(db, t.leadId)
      return { ...t, lead: { _id: t.leadId, buyerName: l?.buyer?.name ?? null, listingTitle: l?.listing?.title ?? l?.project?.name ?? null } }
    }),
    nextCursor,
  })
})

// C4 — tags
on("GET", "/api/v1/crm/tags", (db) => ok({ tags: db.tags.map((t) => ({ ...t, leadCount: db.leads.filter((l) => l.tagIds.includes(t._id)).length })) }))
on("POST", "/api/v1/crm/tags", (db, { body }) => {
  const name = trimStr(body.name)
  if (!name || name.length > 24) return invalid("name", name ? "TOO_LONG" : "REQUIRED")
  if (!TAG_COLORS.includes(body.color as never)) return invalid("color", "INVALID")
  if (db.tags.length >= 30) return fail(409, "LIMIT_REACHED", "30 tags per account", { limit: 30, configKey: "crm_max_tags" })
  if (db.tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) return fail(409, "DUPLICATE", "A tag with that name exists")
  const tag = { _id: newId(db), name, color: body.color as (typeof TAG_COLORS)[number] }
  db.tags.push(tag)
  save()
  return ok(tag, 201)
})
on("PATCH", "/api/v1/crm/tags/:id", (db, { body }, [id]) => {
  const tag = db.tags.find((t) => t._id === id)
  if (!tag) return fail(404, "NOT_FOUND", "Tag not found")
  if ("name" in body) {
    const name = trimStr(body.name)
    if (!name || name.length > 24) return invalid("name", "INVALID")
    if (db.tags.some((t) => t._id !== id && t.name.toLowerCase() === name.toLowerCase())) return fail(409, "DUPLICATE", "A tag with that name exists")
    tag.name = name
  }
  if ("color" in body) {
    if (!TAG_COLORS.includes(body.color as never)) return invalid("color", "INVALID")
    tag.color = body.color as (typeof TAG_COLORS)[number]
  }
  save()
  return ok(tag)
})
on("DELETE", "/api/v1/crm/tags/:id", (db, _r, [id]) => {
  db.tags = db.tags.filter((t) => t._id !== id)
  for (const l of db.leads) l.tagIds = l.tagIds.filter((t) => t !== id)
  save()
  return ok({ deleted: true })
})

// C7 — stages
on("GET", "/api/v1/crm/stages", (db, { tier }) => {
  if (!isKanban(tier)) return fail(403, "TIER_NOT_ALLOWED", "The board is for Jupiter and Venus", { requiredTiers: ["jupiter", "venus"] })
  return ok(sortedStages(db).map((s) => ({ ...s, leadCount: db.leads.filter((l) => l.stageId === s._id && l.delivery === "delivered").length })))
})
on("POST", "/api/v1/crm/stages", (db, { body }) => {
  const name = trimStr(body.name)
  if (!name || name.length > 24) return invalid("name", name ? "TOO_LONG" : "REQUIRED")
  if (!TAG_COLORS.includes(body.color as never)) return invalid("color", "INVALID")
  if (!["open", "won", "lost"].includes(String(body.type))) return invalid("type", "INVALID")
  if (db.stages.length >= 12) return fail(409, "LIMIT_REACHED", "12 stages at most", { limit: 12, configKey: "crm_max_stages" })
  const stage: CrmStageFull = { _id: newId(db), name, color: body.color as CrmStageFull["color"], type: body.type as CrmStageFull["type"], order: db.stages.length }
  // New open stages go before Won/Lost so the board reads left to right.
  const ordered = sortedStages(db)
  const idx = stage.type === "open" ? ordered.findIndex((s) => s.type !== "open") : -1
  ordered.splice(idx >= 0 ? idx : ordered.length, 0, stage)
  ordered.forEach((s, i) => (s.order = i))
  db.stages.push(stage)
  save()
  return ok(stage, 201)
})
on("PUT", "/api/v1/crm/stages/order", (db, { body }) => {
  const ids = body.stageIds as string[]
  if (!Array.isArray(ids) || ids.length !== db.stages.length || db.stages.some((s) => !ids.includes(s._id))) return invalid("stageIds", "MUST_LIST_EVERY_STAGE")
  ids.forEach((sid, i) => {
    const s = db.stages.find((x) => x._id === sid)
    if (s) s.order = i
  })
  save()
  return ok(sortedStages(db))
})
on("PATCH", "/api/v1/crm/stages/:id", (db, { body }, [id]) => {
  const stage = db.stages.find((s) => s._id === id)
  if (!stage) return fail(404, "NOT_FOUND", "Stage not found")
  const next = { ...stage }
  if ("name" in body) {
    const name = trimStr(body.name)
    if (!name || name.length > 24) return invalid("name", "INVALID")
    next.name = name
  }
  if ("color" in body) {
    if (!TAG_COLORS.includes(body.color as never)) return invalid("color", "INVALID")
    next.color = body.color as CrmStageFull["color"]
  }
  if ("type" in body) {
    if (!["open", "won", "lost"].includes(String(body.type))) return invalid("type", "INVALID")
    next.type = body.type as CrmStageFull["type"]
  }
  const problem = checkStageRules(db.stages.map((s) => (s._id === id ? next : s)))
  if (problem) return invalid("type", problem)
  Object.assign(stage, next)
  save()
  return ok(stage)
})
on("DELETE", "/api/v1/crm/stages/:id", (db, { params }, [id]) => {
  const stage = db.stages.find((s) => s._id === id)
  if (!stage) return fail(404, "NOT_FOUND", "Stage not found")
  const remaining = db.stages.filter((s) => s._id !== id)
  const problem = checkStageRules(remaining)
  if (problem) return invalid("stageId", problem)
  const leads = db.leads.filter((l) => l.stageId === id)
  if (leads.length) {
    const target = remaining.find((s) => s._id === params.moveTo)
    if (!target) return invalid("moveTo", "MOVE_TO_REQUIRED", { leadCount: leads.length })
    for (const l of leads) {
      l.stageId = target._id
      activity(db, l._id, "stage_changed", { actorType: "system", payload: { from: stage.name, to: target.name } })
    }
  }
  db.stages = remaining
  sortedStages(db).forEach((s, i) => (s.order = i))
  save()
  return ok({ deleted: true, moved: leads.length })
})

// D1 — custom fields
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40)
on("GET", "/api/v1/crm/fields", (db) => ok({ fields: [...db.fields].sort((a, b) => a.order - b.order) }))
on("POST", "/api/v1/crm/fields", (db, { body, tier }) => {
  const label = trimStr(body.label)
  if (!label || label.length > 40) return invalid("label", label ? "TOO_LONG" : "REQUIRED")
  const type = String(body.type)
  if (!["text", "number", "date", "select", "multiselect", "boolean"].includes(type)) return invalid("type", "INVALID")
  const options = Array.isArray(body.options) ? (body.options as unknown[]).map((o) => trimStr(o)).filter(Boolean) : undefined
  if ((type === "select" || type === "multiselect") && (!options || options.length < 1 || options.length > 20 || options.some((o) => o.length > 40)))
    return invalid("options", "1_TO_20_OPTIONS")
  const max = tier === "M" ? 5 : 20
  if (db.fields.length >= max) return fail(409, "LIMIT_REACHED", `${max} fields at most`, { limit: max, configKey: "crm_max_custom_fields" })
  let key = slug(label) || "field"
  while (db.fields.some((f) => f.key === key)) key = `${key}_2`
  const field = { _id: newId(db), key, label, type: type as never, options, required: !!body.required, order: db.fields.length }
  db.fields.push(field)
  save()
  return ok(field, 201)
})
on("PUT", "/api/v1/crm/fields/order", (db, { body }) => {
  const ids = body.fieldIds as string[]
  if (!Array.isArray(ids)) return invalid("fieldIds", "REQUIRED")
  ids.forEach((fid, i) => {
    const f = db.fields.find((x) => x._id === fid)
    if (f) f.order = i
  })
  save()
  return ok({ fields: [...db.fields].sort((a, b) => a.order - b.order) })
})
on("PATCH", "/api/v1/crm/fields/:id", (db, { body }, [id]) => {
  const f = db.fields.find((x) => x._id === id)
  if (!f) return fail(404, "NOT_FOUND", "Field not found")
  if ("type" in body && body.type !== f.type) return invalid("type", "IMMUTABLE")
  if ("label" in body) {
    const label = trimStr(body.label)
    if (!label || label.length > 40) return invalid("label", "INVALID")
    f.label = label
  }
  if ("options" in body) {
    const options = (body.options as unknown[]).map((o) => trimStr(o)).filter(Boolean)
    if (options.length < 1 || options.length > 20) return invalid("options", "1_TO_20_OPTIONS")
    f.options = options
  }
  if ("required" in body) f.required = !!body.required
  save()
  return ok(f)
})
on("DELETE", "/api/v1/crm/fields/:id", (db, _r, [id]) => {
  db.fields = db.fields.filter((f) => f._id !== id)
  save()
  return ok({ deleted: true })
})

// D2 — views
on("GET", "/api/v1/crm/views", (db) => ok({ views: db.views }))
on("POST", "/api/v1/crm/views", (db, { body }) => {
  const name = trimStr(body.name)
  if (!name || name.length > 40) return invalid("name", name ? "TOO_LONG" : "REQUIRED")
  if (db.views.length >= 20) return fail(409, "LIMIT_REACHED", "20 views at most", { limit: 20 })
  const view = { _id: newId(db), name, filters: (body.filters ?? {}) as never, sort: (body.sort ?? "newest") as never, shared: !!body.shared, ownerUserId: db.team[0].userId }
  db.views.push(view)
  save()
  return ok(view, 201)
})
on("PATCH", "/api/v1/crm/views/:id", (db, { body }, [id]) => {
  const v = db.views.find((x) => x._id === id)
  if (!v) return fail(404, "NOT_FOUND", "View not found")
  Object.assign(v, body)
  save()
  return ok(v)
})
on("DELETE", "/api/v1/crm/views/:id", (db, _r, [id]) => {
  db.views = db.views.filter((v) => v._id !== id)
  save()
  return ok({ deleted: true })
})

// D3 — quick replies
on("GET", "/api/v1/crm/reply-templates", (db) => ok({ templates: db.templates }))
on("POST", "/api/v1/crm/reply-templates", (db, { body }) => {
  const name = trimStr(body.name)
  const text = trimStr(body.body)
  if (!name || name.length > 40) return invalid("name", name ? "TOO_LONG" : "REQUIRED")
  if (!text || text.length > 1000) return invalid("body", text ? "TOO_LONG" : "REQUIRED")
  if (!["whatsapp", "script"].includes(String(body.kind))) return invalid("kind", "INVALID")
  const unknown = unknownPlaceholders(text)
  if (unknown.length) return invalid("body", "UNKNOWN_PLACEHOLDER", { placeholders: unknown })
  if (db.templates.length >= 30) return fail(409, "LIMIT_REACHED", "30 templates at most", { limit: 30 })
  const t = { _id: newId(db), name, kind: body.kind as "whatsapp" | "script", body: text }
  db.templates.push(t)
  save()
  return ok(t, 201)
})
on("PATCH", "/api/v1/crm/reply-templates/:id", (db, { body }, [id]) => {
  const t = db.templates.find((x) => x._id === id)
  if (!t) return fail(404, "NOT_FOUND", "Template not found")
  if ("body" in body) {
    const text = trimStr(body.body)
    if (!text || text.length > 1000) return invalid("body", "INVALID")
    const unknown = unknownPlaceholders(text)
    if (unknown.length) return invalid("body", "UNKNOWN_PLACEHOLDER", { placeholders: unknown })
    t.body = text
  }
  if ("name" in body) t.name = trimStr(body.name) || t.name
  if ("kind" in body && ["whatsapp", "script"].includes(String(body.kind))) t.kind = body.kind as "whatsapp" | "script"
  save()
  return ok(t)
})
on("DELETE", "/api/v1/crm/reply-templates/:id", (db, _r, [id]) => {
  db.templates = db.templates.filter((t) => t._id !== id)
  save()
  return ok({ deleted: true })
})
on("POST", "/api/v1/crm/leads/:id/whatsapp-link", (db, { body }, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered" || !lead.buyer) return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const template = body.templateId ? db.templates.find((t) => t._id === body.templateId) : null
  if (body.templateId && !template) return invalid("templateId", "UNKNOWN")
  const text = template ? renderTemplate(db, template.body, lead) : trimStr(body.text)
  if (!text) return invalid("text", "REQUIRED")
  activity(db, id, "whatsapp_opened", { payload: { templateId: template?._id ?? null } })
  save()
  return ok({ url: `https://wa.me/${lead.buyer.mobile.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` })
})

// D4 — rules
on("GET", "/api/v1/crm/rules", (db) => ok({ rules: db.rules }))
function validateRule(body: Record<string, unknown>): MockResult | null {
  if (!trimStr(body.name) || trimStr(body.name).length > 60) return invalid("name", "1_TO_60_CHARS")
  const trig = body.trigger as { type?: string; days?: number } | undefined
  if (!trig || !["lead_created", "stage_changed", "status_changed", "call_completed", "no_activity", "follow_up_overdue"].includes(String(trig.type))) return invalid("trigger.type", "INVALID")
  if (trig.type === "no_activity" && !(Number(trig.days) >= 1 && Number(trig.days) <= 60)) return invalid("trigger.days", "1_TO_60")
  const actions = body.actions as unknown[]
  if (!Array.isArray(actions) || actions.length === 0) return invalid("actions", "AT_LEAST_ONE")
  return null
}
on("POST", "/api/v1/crm/rules", (db, { body, tier }) => {
  const problem = validateRule(body)
  if (problem) return problem
  const max = tier === "M" ? 3 : tier === "J" ? 10 : 25
  if (db.rules.length >= max) return fail(409, "LIMIT_REACHED", `${max} rules at most`, { limit: max, configKey: "crm_max_rules" })
  const rule: CrmRule = {
    _id: newId(db),
    name: trimStr(body.name),
    enabled: body.enabled !== false,
    trigger: body.trigger as CrmRule["trigger"],
    conditions: (body.conditions as CrmRule["conditions"]) ?? [],
    actions: body.actions as CrmRule["actions"],
    runCount: 0,
    lastRunAt: null,
  }
  db.rules.push(rule)
  save()
  return ok(rule, 201)
})
on("PATCH", "/api/v1/crm/rules/:id", (db, { body }, [id]) => {
  const r = db.rules.find((x) => x._id === id)
  if (!r) return fail(404, "NOT_FOUND", "Rule not found")
  const next = { ...r, ...body } as CrmRule
  const problem = validateRule(next as unknown as Record<string, unknown>)
  if (problem) return problem
  Object.assign(r, body)
  save()
  return ok(r)
})
on("DELETE", "/api/v1/crm/rules/:id", (db, _r, [id]) => {
  db.rules = db.rules.filter((r) => r._id !== id)
  save()
  return ok({ deleted: true })
})
on("GET", "/api/v1/crm/rules/:id/runs", (db, { params }, [id]) => {
  const runs = db.ruleRuns.filter((r) => r.ruleId === id).sort((a, b) => b.at.localeCompare(a.at))
  const { items, nextCursor } = page(runs, params)
  return ok({ runs: items, nextCursor })
})

// D5 — team + settings
on("GET", "/api/v1/crm/team", (db, { tier, actor }) => {
  if (isAgent(actor)) return fail(403, "FORBIDDEN", "Only the owner or a manager can see the team")
  if (tier === "M") return fail(403, "TIER_NOT_ALLOWED", "Teams are for Jupiter and Venus", { requiredTiers: ["jupiter", "venus"] })
  return ok({
    members: db.team.map((m) => ({ ...m, assignedOpenLeads: db.leads.filter((l) => l.assigneeId === m._id && db.stages.find((s) => s._id === l.stageId)?.type === "open").length })),
    invites: db.invites.filter((i) => i.status === "pending"),
  })
})
on("POST", "/api/v1/crm/team/invites", (db, { body, tier }) => {
  const name = trimStr(body.name)
  if (!name || name.length > 60) return invalid("name", "REQUIRED")
  const mobile = trimStr(body.mobile)
  const email = trimStr(body.email)
  if (!mobile && !email) return invalid("mobile", "MOBILE_OR_EMAIL_REQUIRED")
  if (mobile && !/^[6-9]\d{9}$/.test(mobile.replace(/\D/g, "").slice(-10))) return invalid("mobile", "INVALID")
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalid("email", "INVALID")
  if (!["manager", "agent"].includes(String(body.role))) return invalid("role", "INVALID")
  const max = tier === "J" ? 5 : 25
  if (db.team.length + db.invites.filter((i) => i.status === "pending").length >= max + 1)
    return fail(409, "LIMIT_REACHED", `${max} team members at most`, { limit: max, configKey: "crm_max_team_members" })
  const inviteId = newId(db)
  const invite = {
    _id: inviteId,
    // Demo only: a real backend never returns the token — it's sent to the invitee by SMS/email.
    demoJoinToken: `demo-${inviteId}`,
    name,
    destinationMasked: mobile ? `+91 ••••• •${mobile.slice(-4)}` : `${email.slice(0, 3)}•••@${email.split("@")[1]}`,
    role: body.role as "manager" | "agent",
    status: "pending" as const,
    expiresAt: new Date(Date.now() + 7 * DAY).toISOString(),
  }
  db.invites.push(invite)
  save()
  return ok(invite, 201)
})
on("DELETE", "/api/v1/crm/team/invites/:id", (db, _r, [id]) => {
  const i = db.invites.find((x) => x._id === id)
  if (i) i.status = "revoked"
  save()
  return ok({ revoked: true })
})
on("PATCH", "/api/v1/crm/team/members/:id", (db, { body }, [id]) => {
  const m = db.team.find((x) => x._id === id)
  if (!m) return fail(404, "NOT_FOUND", "Member not found")
  if (m.role === "owner") return fail(403, "FORBIDDEN", "The owner can't be changed")
  if ("role" in body && ["manager", "agent"].includes(String(body.role))) m.role = body.role as "manager" | "agent"
  if ("status" in body && ["active", "disabled"].includes(String(body.status))) m.status = body.status as "active" | "disabled"
  save()
  return ok(m)
})
on("DELETE", "/api/v1/crm/team/members/:id", (db, _r, [id]) => {
  const m = db.team.find((x) => x._id === id)
  if (m?.role === "owner") return fail(403, "FORBIDDEN", "The owner can't be removed")
  db.team = db.team.filter((x) => x._id !== id)
  for (const l of db.leads) if (l.assigneeId === id) l.assigneeId = null
  save()
  return ok({ deleted: true })
})
on("GET", "/api/v1/crm/settings", (db) => ok(db.settings))

// §17 — accounts, invite preview/accept, leave
on("GET", "/api/v1/crm/accounts", (db, { tier }) =>
  ok({
    accounts: [
      { sellerAccountId: "me", sellerName: `${db.sellerName} (my CRM)`, tier: tier === "M" ? "mercury" : tier === "V" ? "venus" : "jupiter", role: "owner" },
      DEMO_TEAM_ACCOUNT,
    ],
  }),
)
on("GET", "/api/v1/crm/team/invites/:token", (db, _r, [token]) => {
  const inv = db.invites.find((i) => (i as { demoJoinToken?: string }).demoJoinToken === token)
  if (!inv) return fail(404, "NOT_FOUND", "This invite link isn't valid")
  if (inv.status !== "pending" || Date.parse(inv.expiresAt) < Date.now()) return fail(410, "INVITE_EXPIRED", "This invite has expired or was revoked")
  return ok({ sellerName: db.sellerName, role: inv.role, expiresAt: inv.expiresAt, status: inv.status })
})
on("POST", "/api/v1/crm/team/invites/:token/accept", (db, _r, [token]) => {
  const inv = db.invites.find((i) => (i as { demoJoinToken?: string }).demoJoinToken === token)
  if (!inv) return fail(404, "NOT_FOUND", "This invite link isn't valid")
  if (inv.status !== "pending") return fail(410, "INVITE_EXPIRED", "This invite has expired or was revoked")
  inv.status = "accepted"
  save()
  return ok({ account: { ...DEMO_TEAM_ACCOUNT, sellerName: db.sellerName, role: inv.role } })
})
on("POST", "/api/v1/crm/team/leave", (_db, { actor }) => {
  if (!actor.accountId) return fail(403, "FORBIDDEN", "The owner can't leave their own CRM")
  return ok({ left: true })
})
on("PATCH", "/api/v1/crm/settings", (db, { body }) => {
  const s = db.settings
  if ("assignmentMode" in body) {
    if (!["manual", "round_robin"].includes(String(body.assignmentMode))) return invalid("assignmentMode", "INVALID")
    s.assignmentMode = body.assignmentMode as "manual" | "round_robin"
  }
  if ("reminderLeadMinutes" in body) {
    const v = Number(body.reminderLeadMinutes)
    if (!(v >= 0 && v <= 1440)) return invalid("reminderLeadMinutes", "0_TO_1440")
    s.reminderLeadMinutes = v
  }
  if ("staleLeadDays" in body) {
    const v = Number(body.staleLeadDays)
    if (!(v >= 1 && v <= 60)) return invalid("staleLeadDays", "1_TO_60")
    s.staleLeadDays = v
  }
  if ("reminderChannels" in body) s.reminderChannels = { ...s.reminderChannels, ...(body.reminderChannels as object), inApp: true }
  save()
  return ok(s)
})

// D6 — co-broker
on("POST", "/api/v1/crm/leads/:id/co-broker", (db, { body, tier }, [id]) => {
  if (tier !== "J") return fail(403, "TIER_NOT_ALLOWED", "Co-brokers are for Jupiter", { requiredTiers: ["jupiter"] })
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to work this lead")
  const mobile = trimStr(body.mobile).replace(/\D/g, "").slice(-10)
  if (!/^[6-9]\d{9}$/.test(mobile)) return invalid("mobile", "INVALID")
  lead.coBroker = { userId: newId(db), name: `Broker •${mobile.slice(-4)}` }
  activity(db, id, "co_broker_added", { payload: { userId: lead.coBroker.userId } })
  save()
  return ok(withComputed(db, lead))
})
on("DELETE", "/api/v1/crm/leads/:id/co-broker", (db, _r, [id]) => {
  const lead = findLead(db, id)
  if (!lead) return fail(404, "NOT_FOUND", "Lead not found")
  if (lead.coBroker) activity(db, id, "co_broker_removed", { payload: { userId: lead.coBroker.userId } })
  lead.coBroker = null
  save()
  return ok(withComputed(db, lead))
})

// D7 — bulk
on("POST", "/api/v1/crm/leads/bulk", (db, { body, tier }) => {
  const ids = body.leadIds as string[]
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) return invalid("leadIds", "1_TO_100")
  const action = String(body.action)
  const value = body.value
  let updated = 0
  const skipped: { id: string; reason: string }[] = []
  for (const id of ids) {
    const lead = findLead(db, id)
    if (!lead) {
      skipped.push({ id, reason: "NOT_FOUND" })
      continue
    }
    if (lead.delivery !== "delivered") {
      skipped.push({ id, reason: "LEAD_LOCKED" })
      continue
    }
    switch (action) {
      case "move_stage": {
        const stage = db.stages.find((s) => s._id === value)
        if (!stage || !isKanban(tier)) {
          skipped.push({ id, reason: "INVALID_STAGE" })
          continue
        }
        const from = stageName(db, lead.stageId)
        lead.stageId = stage._id
        activity(db, id, "stage_changed", { payload: { from, to: stage.name } })
        runRules(db, lead, "stage_changed", { stageId: stage._id })
        break
      }
      case "set_status":
        lead.mercuryStatus = value as MercuryStatus
        activity(db, id, "status_changed", { payload: { to: value } })
        break
      case "add_tags":
        lead.tagIds = Array.from(new Set([...lead.tagIds, ...(value as string[])])).slice(0, 10)
        activity(db, id, "tags_changed", { payload: { added: (value as string[]).map((t) => db.tags.find((x) => x._id === t)?.name), removed: [] } })
        break
      case "remove_tags":
        lead.tagIds = lead.tagIds.filter((t) => !(value as string[]).includes(t))
        activity(db, id, "tags_changed", { payload: { added: [], removed: (value as string[]).map((t) => db.tags.find((x) => x._id === t)?.name) } })
        break
      case "set_priority":
        lead.priority = value as CrmLeadFull["priority"]
        activity(db, id, "priority_changed", { payload: { to: value } })
        break
      case "assign":
        lead.assigneeId = (value as string | null) ?? null
        activity(db, id, "assigned", { payload: { toMemberId: value } })
        break
      case "set_follow_up":
        lead.followUpAt = value ? new Date(String(value)).toISOString() : null
        activity(db, id, "follow_up_set", { payload: { followUpAt: lead.followUpAt } })
        break
      default:
        return invalid("action", "INVALID")
    }
    updated++
  }
  save()
  return ok({ updated, skipped })
})

// D8 — export (CSV text)
on("GET", "/api/v1/crm/leads/export", (db, { params, tier }) => {
  const rows = filterLeads(db, params, tier).slice(0, 5000)
  const esc = (v: unknown) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = ["Lead ID", "Received", "Channel", isKanban(tier) ? "Stage" : "Status", "Priority", "Tags", "Follow-up", "Buyer name", "Buyer mobile", "Listing / project", "City", "Assignee", ...db.fields.map((f) => f.label)]
  const lines = rows.map((l) =>
    [
      l._id,
      l.createdAt,
      l.channel,
      isKanban(tier) ? stageName(db, l.stageId) : l.mercuryStatus,
      l.priority,
      l.tagIds.map((t) => db.tags.find((x) => x._id === t)?.name),
      l.followUpAt,
      l.buyer?.name,
      l.delivery === "delivered" ? l.buyer?.mobile : "",
      l.listing?.title ?? l.project?.name,
      l.listing?.city ?? l.project?.city,
      db.team.find((m) => m._id === l.assigneeId)?.name,
      ...db.fields.map((f) => l.customFields[f.key]),
    ]
      .map(esc)
      .join(","),
  )
  return ok(`﻿${[header.map(esc).join(","), ...lines].join("\n")}`)
})

// D9 — analytics
on("GET", "/api/v1/crm/analytics", (db, { params, tier }) => {
  const to = params.to ?? new Date().toISOString().slice(0, 10)
  const from = params.from ?? new Date(Date.now() - 29 * DAY).toISOString().slice(0, 10)
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || from > to) return invalid("from", "INVALID_RANGE")
  return ok(analytics(db, tier, from, to))
})

// D10 — chat
function threadView(db: MockDb, t: MockDb["threads"][number]) {
  const msgs = db.messages.filter((m) => m.threadId === t._id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const last = msgs.at(-1)
  return {
    _id: t._id,
    leadId: t.leadId,
    side: t.side,
    counterpartName: t.counterpartName,
    lead: { listingTitle: t.listingTitle, projectName: t.projectName },
    lastMessage: last ? { text: last.text, at: last.createdAt, mine: last.mine } : null,
    unread: msgs.filter((m) => !m.mine && !m.read).length,
  }
}
const maskContacts = (text: string) => text.replace(/(\+?\d[\d\s-]{8,}\d)/g, "[hidden]").replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[hidden]")
on("GET", "/api/v1/chat/threads", (db, { params }) => {
  const rows = db.threads
    .filter((t) => !params.side || t.side === params.side)
    .map((t) => threadView(db, t))
    .sort((a, b) => (b.lastMessage?.at ?? "").localeCompare(a.lastMessage?.at ?? ""))
  return ok({ threads: rows })
})
on("POST", "/api/v1/chat/threads", (db, { body }) => {
  const leadId = String(body.leadId ?? "")
  const existing = db.threads.find((t) => t.leadId === leadId)
  if (existing) return ok(threadView(db, existing))
  const lead = findLead(db, leadId)
  const enquiry = db.enquiries.find((e) => e.leadId === leadId)
  if (lead && lead.delivery !== "delivered") return fail(409, "LEAD_LOCKED", "Renew to message this buyer")
  if (!lead && !enquiry) return fail(404, "NOT_FOUND", "Lead not found")
  const t = {
    _id: newId(db),
    leadId,
    side: (lead ? "seller" : "buyer") as "seller" | "buyer",
    counterpartName: lead?.buyer?.name ?? "Seller",
    listingTitle: lead?.listing?.title ?? enquiry?.listing?.title ?? null,
    projectName: lead?.project?.name ?? enquiry?.project?.name ?? null,
  }
  db.threads.push(t)
  save()
  return ok(threadView(db, t), 201)
})
on("GET", "/api/v1/chat/threads/:id/messages", (db, _r, [id]) => {
  if (!db.threads.some((t) => t._id === id)) return fail(404, "NOT_FOUND", "Thread not found")
  return ok({ messages: db.messages.filter((m) => m.threadId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), nextCursor: null })
})
on("POST", "/api/v1/chat/threads/:id/messages", (db, { body }, [id]) => {
  const t = db.threads.find((x) => x._id === id)
  if (!t) return fail(404, "NOT_FOUND", "Thread not found")
  const text = trimStr(body.text)
  if (!text || text.length > 2000) return invalid("text", text ? "TOO_LONG" : "REQUIRED")
  const msg = { _id: newId(db), threadId: id, mine: true, senderName: "You", text: maskContacts(text), createdAt: nowIso(), read: true }
  db.messages.push(msg)
  // Demo: the other side answers a few seconds later.
  const reply = { _id: newId(db), threadId: id, mine: false, senderName: t.counterpartName, text: "Thanks! Noted — I'll get back to you shortly.", createdAt: new Date(Date.now() + 4000).toISOString(), read: false }
  db.messages.push(reply)
  if (t.side === "seller") activity(db, t.leadId, "note", { note: "Replied in chat", actorType: "seller" })
  save()
  return ok(msg, 201)
})
on("POST", "/api/v1/chat/threads/:id/read", (db, _r, [id]) => {
  for (const m of db.messages) if (m.threadId === id && !m.mine && Date.parse(m.createdAt) <= Date.now()) m.read = true
  save()
  return ok({ read: true })
})
on("GET", "/api/v1/chat/unread-count", (db, { params }) =>
  ok({
    count: db.messages.filter((m) => !m.mine && !m.read && Date.parse(m.createdAt) <= Date.now() && (!params.side || db.threads.find((t) => t._id === m.threadId)?.side === params.side)).length,
  }),
)

// A9 / B4
on("GET", "/api/v1/users/me/enquiries", (db, { params }) => {
  const rows = params.channel ? db.enquiries.filter((e) => e.channel === params.channel) : db.enquiries
  const { items, nextCursor } = page(rows, params)
  return ok({ enquiries: items, nextCursor })
})
on("GET", "/api/v1/projects/mine", (db) => ok({ projects: db.projects }))

// ── demo-only helpers (not part of the backend spec) ─────────────────────
/** Simulate a buyer contacting the seller, so rules and alerts can be tried. */
export function simulateIncomingLead(channel?: LeadChannel) {
  const db = load()
  const channels: LeadChannel[] = ["whatsapp", "call", "callback", "site_visit", "enquiry_form"]
  const ch = channel ?? channels[Math.floor(Math.random() * channels.length)]
  const names = ["Aarav T.", "Diya R.", "Yash G.", "Sara N.", "Krish V."]
  const listing = db.listings[Math.floor(Math.random() * db.listings.length)]
  const first = sortedStages(db)[0]
  const lead: CrmLeadFull = {
    _id: newId(db),
    channel: ch,
    delivery: "delivered",
    mercuryStatus: "new",
    stageId: first?._id ?? null,
    message: ch === "enquiry_form" ? "Hi, please share more details and the best price." : null,
    preferredTime: ch === "callback" || ch === "site_visit" ? new Date(Date.now() + 26 * HOUR).toISOString() : null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    source: "listing_page",
    listing,
    project: null,
    unit: null,
    buyer: { _id: newId(db), name: names[Math.floor(Math.random() * names.length)], mobile: `+91 90000 ${String(Math.floor(10000 + Math.random() * 89999))}` },
    followUpAt: null,
    followUpNote: null,
    priority: null,
    tagIds: [],
    customFields: {},
    assigneeId: db.settings.assignmentMode === "round_robin" ? (db.team.filter((m) => m.role === "agent" && m.status === "active")[db.leads.length % 2]?._id ?? null) : null,
    coBroker: null,
    firstContactAt: null,
    lastActivityAt: nowIso(),
    openTaskCount: 0,
  }
  db.leads.unshift(lead)
  db.activities.push({ _id: newId(db), leadId: lead._id, type: "created", actorType: "buyer", actorName: lead.buyer?.name ?? "Buyer", createdAt: lead.createdAt })
  runRules(db, lead, "lead_created")
  save()
  return lead
}

// ── entry point ──────────────────────────────────────────────────────────
export function isCrmMockPath(path: string) {
  return CRM_MOCK_PREFIXES.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p))
}

export function handleCrmMock(
  method: string,
  path: string,
  params: Record<string, string>,
  body: unknown,
  tier: Tier,
  actor: Actor = { accountId: null, role: "owner" },
): MockResult | null {
  const db = load()
  // Agents can't change account-wide settings (spec §9).
  const settingsWrite =
    method.toUpperCase() !== "GET" && /^\/api\/v1\/crm\/(stages|fields|tags|reply-templates|rules|team(?!\/leave)|settings)/.test(path)
  const blocked = settingsWrite ? notForAgents(actor) : null
  if (blocked) return blocked
  for (const [m, re, handler] of routes) {
    if (m !== method.toUpperCase()) continue
    const match = path.match(re)
    if (match) {
      try {
        return handler(db, { method, path, params, body: (body ?? {}) as Record<string, unknown>, tier, actor }, match.slice(1).map(decodeURIComponent))
      } catch (e) {
        return fail(500, "INTERNAL", e instanceof Error ? e.message : "Demo error")
      }
    }
  }
  return null
}
