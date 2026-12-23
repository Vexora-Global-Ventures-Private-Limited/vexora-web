/**
 * Sample data for CRM demo mode. Fictional people, listings and projects —
 * never real users. Dates are generated relative to "now" so overdue /
 * today / upcoming always mean something.
 */
import type { LeadChannel, MercuryStatus } from "@/store/api/leadsApi"
import type {
  BuyerEnquiry,
  CrmField,
  CrmLeadFull,
  CrmRule,
  CrmRuleRun,
  CrmSettings,
  CrmStageFull,
  CrmTag,
  CrmTask,
  CrmView,
  MyProject,
  ReplyTemplate,
  TeamInvite,
  TeamMember,
} from "@/lib/crm/types"

export type MockActivity = {
  _id: string
  leadId: string
  actorName?: string | null
  type: string
  note?: string
  payload?: Record<string, unknown>
  actorType: "seller" | "team_member" | "system" | "buyer"
  createdAt: string
}

export type MockThread = { _id: string; leadId: string; side: "seller" | "buyer"; counterpartName: string; listingTitle: string | null; projectName: string | null }
export type MockMessage = { _id: string; threadId: string; mine: boolean; senderName: string; text: string; createdAt: string; read: boolean }

export type MockDb = {
  v: 1
  seq: number
  sellerName: string
  listings: { _id: string; title: string; city: string; slug: string }[]
  projects: MyProject[]
  stages: CrmStageFull[]
  tags: CrmTag[]
  fields: CrmField[]
  views: CrmView[]
  templates: ReplyTemplate[]
  rules: CrmRule[]
  ruleRuns: CrmRuleRun[]
  team: TeamMember[]
  invites: TeamInvite[]
  settings: CrmSettings
  leads: CrmLeadFull[]
  activities: MockActivity[]
  tasks: CrmTask[]
  threads: MockThread[]
  messages: MockMessage[]
  enquiries: BuyerEnquiry[]
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Small deterministic random so the sample data is stable between resets. */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const oid = (n: number) => `d3m0${n.toString(16).padStart(20, "0")}`

export function createSeed(now = Date.now()): MockDb {
  const rand = rng(42)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
  let n = 1
  const id = () => oid(n++)
  const iso = (ms: number) => new Date(ms).toISOString()

  const listings = [
    { _id: id(), title: "3 BHK with deck, Baner", city: "Pune", slug: "demo-3bhk-baner" },
    { _id: id(), title: "2 BHK near metro, Wakad", city: "Pune", slug: "demo-2bhk-wakad" },
    { _id: id(), title: "Sea-view 2 BHK, Bandra West", city: "Mumbai", slug: "demo-2bhk-bandra" },
    { _id: id(), title: "Villa plot, Lonavala", city: "Pune", slug: "demo-plot-lonavala" },
    { _id: id(), title: "Office floor, Hinjewadi Phase 1", city: "Pune", slug: "demo-office-hinjewadi" },
    { _id: id(), title: "1 BHK starter home, Thane West", city: "Thane", slug: "demo-1bhk-thane" },
  ]

  const projects: MyProject[] = [
    {
      _id: id(),
      name: "Crest Horizon",
      city: "Pune",
      locality: "Baner",
      status: "active",
      description: "1, 2 and 3 BHK homes with a clubhouse, pool and landscaped gardens, minutes from Hinjewadi.",
      towerCount: 2,
      unitCount: 5,
      unitsByStatus: { available: 3, blocked: 1, sold: 1 },
      priceMinPaise: 545_000_000,
      priceMaxPaise: 1_480_000_000,
      createdAt: iso(now - 40 * DAY),
    },
    {
      _id: id(),
      name: "Sahyadri Greens",
      city: "Pune",
      locality: "Wakad",
      status: "active",
      description: "Garden-facing 2 BHK homes with solar power and rainwater harvesting.",
      towerCount: 3,
      unitCount: 18,
      unitsByStatus: { available: 11, blocked: 2, sold: 5 },
      priceMinPaise: 720_000_000,
      priceMaxPaise: 990_000_000,
      createdAt: iso(now - 90 * DAY),
    },
  ]

  const stageDefs: [string, CrmStageFull["color"], CrmStageFull["type"]][] = [
    ["New", "blue", "open"],
    ["Contacted", "teal", "open"],
    ["Qualified", "purple", "open"],
    ["Visit", "amber", "open"],
    ["Negotiation", "orange", "open"],
    ["Won", "green", "won"],
    ["Lost", "red", "lost"],
  ]
  const stages: CrmStageFull[] = stageDefs.map(([name, color, type], i) => ({ _id: id(), name, color, type, order: i }))

  const tags: CrmTag[] = [
    { _id: id(), name: "Hot", color: "red" },
    { _id: id(), name: "NRI", color: "blue" },
    { _id: id(), name: "Investor", color: "purple" },
    { _id: id(), name: "Home loan", color: "teal" },
    { _id: id(), name: "Ready to move", color: "green" },
  ]

  const fields: CrmField[] = [
    { _id: id(), key: "budget", label: "Budget (₹)", type: "number", required: false, order: 0 },
    { _id: id(), key: "configuration", label: "Configuration wanted", type: "select", options: ["1 BHK", "2 BHK", "3 BHK", "4+ BHK"], required: true, order: 1 },
    { _id: id(), key: "loan_needed", label: "Needs a home loan", type: "boolean", required: false, order: 2 },
    { _id: id(), key: "move_in_by", label: "Move in by", type: "date", required: false, order: 3 },
    { _id: id(), key: "source_detail", label: "How they found us", type: "text", required: false, order: 4 },
  ]

  const team: TeamMember[] = [
    { _id: id(), userId: id(), name: "You (owner)", mobileMasked: "+91 ••••• •0001", role: "owner", status: "active", assignedOpenLeads: 0 },
    { _id: id(), userId: id(), name: "Priya K.", mobileMasked: "+91 ••••• •0002", role: "manager", status: "active", assignedOpenLeads: 0 },
    { _id: id(), userId: id(), name: "Arjun D.", mobileMasked: "+91 ••••• •0003", role: "agent", status: "active", assignedOpenLeads: 0 },
    { _id: id(), userId: id(), name: "Sneha P.", mobileMasked: "+91 ••••• •0004", role: "agent", status: "active", assignedOpenLeads: 0 },
  ]
  const invites: TeamInvite[] = [
    { _id: id(), name: "Vikram S.", destinationMasked: "vik•••@example.com", role: "agent", status: "pending", expiresAt: iso(now + 5 * DAY) },
  ]

  const templates: ReplyTemplate[] = [
    {
      _id: id(),
      name: "First reply",
      kind: "whatsapp",
      body: "Hi {{buyerName}}, thanks for your interest in {{listingTitle}}. When would be a good time for a quick call?",
    },
    {
      _id: id(),
      name: "Site visit confirmation",
      kind: "whatsapp",
      body: "Hi {{buyerName}}, your site visit for {{listingTitle}} is confirmed for {{preferredTime}}. — {{sellerName}}",
    },
    {
      _id: id(),
      name: "Qualifying call script",
      kind: "script",
      body: "1. Budget range? 2. Configuration? 3. Home loan needed? 4. When do they want to move in? 5. Book a visit.",
    },
  ]

  const settings: CrmSettings = {
    assignmentMode: "manual",
    reminderChannels: { inApp: true, email: true, whatsapp: false },
    reminderLeadMinutes: 30,
    staleLeadDays: 3,
  }

  const firstNames = ["Rohan", "Ananya", "Kabir", "Meera", "Aditya", "Ishita", "Vivek", "Pooja", "Siddharth", "Neha", "Rahul", "Kavya", "Aman", "Tanvi", "Nikhil", "Riya", "Harsh", "Divya"]
  const initials = "ABCDGJKMNPRSTV"
  const channels: LeadChannel[] = ["whatsapp", "whatsapp", "call", "callback", "site_visit", "enquiry_form"]
  const statuses: MercuryStatus[] = ["new", "contacted", "visit_scheduled", "negotiating", "closed"]
  const messages = [
    "Is the price negotiable?",
    "Can I visit this weekend?",
    "Is parking included?",
    "Looking to move in by March. Please share the floor plan.",
    "Do you accept home loans from SBI?",
    "",
  ]

  const leads: CrmLeadFull[] = []
  const activities: MockActivity[] = []
  const tasks: CrmTask[] = []

  for (let i = 0; i < 38; i++) {
    const _id = id()
    const createdMs = now - Math.floor(rand() * 45 * DAY) - HOUR
    const channel = pick(channels)
    const undelivered = i % 11 === 10
    const fromProject = i % 5 === 4
    const project = fromProject ? projects[i % 2] : null
    const listing = fromProject ? null : listings[i % listings.length]
    const stageIndex = Math.min(6, Math.floor(rand() * 7))
    const statusIndex = Math.min(4, Math.floor(stageIndex * 0.75))
    const name = `${pick(firstNames)} ${initials[Math.floor(rand() * initials.length)]}.`
    const contacted = stageIndex > 0
    const followUpRoll = rand()
    const followUpAt = undelivered
      ? null
      : followUpRoll < 0.12
        ? iso(now - (2 + Math.floor(rand() * 40)) * HOUR) // overdue
        : followUpRoll < 0.25
          ? iso(new Date(now).setHours(17, 30, 0, 0)) // today
          : followUpRoll < 0.42
            ? iso(now + (1 + Math.floor(rand() * 6)) * DAY) // upcoming
            : null
    const lead: CrmLeadFull = {
      _id,
      channel,
      delivery: undelivered ? "undelivered" : "delivered",
      mercuryStatus: statuses[statusIndex],
      stageId: stages[stageIndex]._id,
      message: channel === "enquiry_form" || channel === "callback" ? pick(messages) || null : null,
      preferredTime:
        channel === "callback" || channel === "site_visit" ? iso(now + (Math.floor(rand() * 96) - 24) * HOUR) : null,
      createdAt: iso(createdMs),
      updatedAt: iso(createdMs),
      source: fromProject ? "project_page" : i % 7 === 3 ? "featured_ad" : i % 6 === 2 ? "search" : "listing_page",
      listing,
      project: project ? { _id: project._id, name: project.name, city: project.city, locality: project.locality } : null,
      unit: null,
      buyer: undelivered ? null : { _id: id(), name, mobile: `+91 90000 ${String(10000 + i * 37).slice(-5)}` },
      followUpAt,
      followUpNote: followUpAt ? pick(["Call back after 6 pm", "Share brochure", "Confirm visit time", "Check loan eligibility"]) : null,
      priority: undelivered ? null : pick([null, null, "low", "medium", "high"] as const),
      tagIds: undelivered ? [] : tags.filter(() => rand() < 0.22).map((t) => t._id).slice(0, 3),
      customFields: undelivered
        ? {}
        : {
            ...(rand() < 0.6 ? { budget: (40 + Math.floor(rand() * 120)) * 100_000 } : {}),
            ...(rand() < 0.6 ? { configuration: pick(["1 BHK", "2 BHK", "3 BHK"]) } : {}),
            ...(rand() < 0.4 ? { loan_needed: rand() < 0.5 } : {}),
          },
      assigneeId: undelivered ? null : rand() < 0.6 ? team[1 + Math.floor(rand() * 3)]._id : null,
      coBroker: null,
      firstContactAt: contacted ? iso(createdMs + Math.floor(rand() * 5 * HOUR)) : null,
      lastActivityAt: iso(createdMs),
      openTaskCount: 0,
    }
    leads.push(lead)

    activities.push({ _id: id(), leadId: _id, type: "created", actorType: "buyer", createdAt: lead.createdAt })
    if (!undelivered) {
      let t = createdMs
      for (let s = 1; s <= stageIndex; s++) {
        t += Math.floor((4 + rand() * 40) * HOUR)
        if (t > now) t = now - (stageIndex - s + 1) * 60_000
        activities.push({
          _id: id(),
          leadId: _id,
          type: "stage_changed",
          payload: { from: stages[s - 1].name, to: stages[s].name },
          actorType: "seller",
          createdAt: iso(t),
        })
        if (s === 1 && (channel === "call" || channel === "callback")) {
          activities.push({
            _id: id(),
            leadId: _id,
            type: "call_completed",
            payload: { durationSec: 60 + Math.floor(rand() * 400), status: "answered" },
            actorType: "system",
            createdAt: iso(t - 10 * 60_000),
          })
        }
      }
      if (rand() < 0.5) {
        activities.push({
          _id: id(),
          leadId: _id,
          type: "note",
          note: pick(["Wants a corner flat.", "Budget is flexible for the right floor.", "Will bring parents for the visit.", "Asked about maintenance charges."]),
          actorType: "seller",
          createdAt: iso(Math.min(now - 60_000, createdMs + 6 * HOUR)),
        })
      }
      lead.lastActivityAt = activities.filter((a) => a.leadId === _id).map((a) => a.createdAt).sort().at(-1) ?? lead.createdAt
      if (rand() < 0.35) {
        const due = rand() < 0.3 ? now - 5 * HOUR : now + Math.floor(rand() * 4 * DAY)
        tasks.push({ _id: id(), leadId: _id, title: pick(["Send floor plan", "Share payment schedule", "Arrange site visit", "Get loan pre-approval docs"]), dueAt: iso(due), doneAt: null, createdBy: team[0].userId, createdAt: lead.createdAt })
        lead.openTaskCount = 1
      }
    }
  }
  leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  for (const a of activities) {
    const lead = leads.find((l) => l._id === a.leadId)
    a.actorName = a.actorType === "buyer" ? lead?.buyer?.name ?? "Buyer" : a.actorType === "system" ? "Automation" : "You"
  }
  for (const m of team) m.assignedOpenLeads = leads.filter((l) => l.assigneeId === m._id && l.stageId !== stages[5]._id && l.stageId !== stages[6]._id).length

  const views: CrmView[] = [
    { _id: id(), name: "Hot leads", filters: { tagIds: tags[0]._id }, sort: "follow_up", shared: true, ownerUserId: team[0].userId },
    { _id: id(), name: "Follow-ups due", filters: { followUp: "overdue" }, sort: "follow_up", shared: false, ownerUserId: team[0].userId },
  ]

  const rules: CrmRule[] = [
    {
      _id: id(),
      name: "Callbacks are urgent",
      enabled: true,
      trigger: { type: "lead_created" },
      conditions: [{ field: "channel", op: "in", value: ["callback", "site_visit"] }],
      actions: [
        { type: "set_priority", value: "high" },
        { type: "set_follow_up", value: { inHours: 2 } },
      ],
      runCount: 9,
      lastRunAt: iso(now - 3 * HOUR),
    },
    {
      _id: id(),
      name: "Answered call → Contacted",
      enabled: true,
      trigger: { type: "call_completed" },
      conditions: [],
      actions: [{ type: "move_stage", value: stages[1]._id }],
      runCount: 4,
      lastRunAt: iso(now - DAY),
    },
    {
      _id: id(),
      name: "Quiet for 3 days → remind me",
      enabled: false,
      trigger: { type: "no_activity", days: 3 },
      conditions: [],
      actions: [{ type: "notify", value: { message: "This lead has gone quiet." } }],
      runCount: 0,
      lastRunAt: null,
    },
  ]

  // Chat: seller-side threads on 3 delivered leads, buyer-side on 2 enquiries.
  const threads: MockThread[] = []
  const chatMessages: MockMessage[] = []
  const deliveredLeads = leads.filter((l) => l.buyer).slice(0, 3)
  for (const [i, l] of deliveredLeads.entries()) {
    const t: MockThread = { _id: id(), leadId: l._id, side: "seller", counterpartName: l.buyer!.name, listingTitle: l.listing?.title ?? null, projectName: l.project?.name ?? null }
    threads.push(t)
    const base = now - (i + 1) * 5 * HOUR
    chatMessages.push(
      { _id: id(), threadId: t._id, mine: false, senderName: l.buyer!.name, text: "Hello, is this still available?", createdAt: iso(base), read: true },
      { _id: id(), threadId: t._id, mine: true, senderName: "You", text: "Yes it is! Would you like to visit this week?", createdAt: iso(base + 20 * 60_000), read: true },
      { _id: id(), threadId: t._id, mine: false, senderName: l.buyer!.name, text: i === 0 ? "Saturday morning works. Can you share the exact location?" : "Sure, I'll confirm by tonight.", createdAt: iso(base + 3 * HOUR), read: i !== 0 },
    )
  }

  const enquiries: BuyerEnquiry[] = [
    { leadId: id(), listing: { _id: listings[2]._id, slug: listings[2].slug, title: listings[2].title, city: "Mumbai", cover: null, price: 3_200_000_000 }, project: null, channel: "whatsapp", createdAt: iso(now - 2 * DAY), buyerStatus: "Contacted" },
    { leadId: id(), listing: { _id: listings[0]._id, slug: listings[0].slug, title: listings[0].title, city: "Pune", cover: null, price: 1_450_000_000 }, project: null, channel: "site_visit", createdAt: iso(now - 6 * DAY), buyerStatus: "Visit" },
    { leadId: id(), listing: null, project: { _id: projects[1]._id, name: projects[1].name, city: "Pune", locality: "Wakad" }, channel: "enquiry_form", createdAt: iso(now - 9 * DAY), buyerStatus: "new" },
  ]
  for (const e of enquiries.slice(0, 2)) {
    const t: MockThread = { _id: id(), leadId: e.leadId, side: "buyer", counterpartName: "Seller", listingTitle: e.listing?.title ?? null, projectName: e.project?.name ?? null }
    threads.push(t)
    chatMessages.push(
      { _id: id(), threadId: t._id, mine: true, senderName: "You", text: "Hi, is the price negotiable?", createdAt: iso(now - 30 * HOUR), read: true },
      { _id: id(), threadId: t._id, mine: false, senderName: "Seller", text: "A little, for a quick closing. When can you visit?", createdAt: iso(now - 28 * HOUR), read: false },
    )
  }

  return {
    v: 1,
    seq: n,
    sellerName: "Sahyadri Crest Developers",
    listings,
    projects,
    stages,
    tags,
    fields,
    views,
    templates,
    rules,
    ruleRuns: [],
    team,
    invites,
    settings,
    leads,
    activities,
    tasks,
    threads,
    messages: chatMessages,
    enquiries,
  }
}
