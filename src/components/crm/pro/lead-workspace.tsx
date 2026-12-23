"use client"

import { useId, useState } from "react"
import { CalendarClock, Check, MessageCircle, Plus, Send, Trash2, UserCheck, Users } from "lucide-react"
import { toast } from "sonner"
import type { Tier } from "@/lib/nav-store"
import { cn } from "@/lib/utils"
import { getApiErrorDetails, getApiErrorMessage } from "@/lib/api-error"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import type { CrmLeadPatch, CustomFieldValue, Priority } from "@/lib/crm/types"
import type { Lead } from "@/store/api/leadsApi"
import {
  useAddCoBrokerMutation,
  useAddLeadTaskMutation,
  useDeleteTaskMutation,
  useGetFieldsQuery,
  useGetLeadTasksQuery,
  useGetReplyTemplatesQuery,
  useGetTagsQuery,
  useGetTeamQuery,
  useOpenChatThreadMutation,
  usePatchCrmLeadMutation,
  useRemoveCoBrokerMutation,
  useUpdateTaskMutation,
  useWhatsappLinkMutation,
} from "@/store/api/crmApi"
import { PRIORITY_LABEL, followUpLabel, type CrmLeadRow } from "@/components/crm/crm-lead"
import { StatusPill } from "@/components/dashboard/status-pill"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  ComingSoon,
  CustomFieldInput,
  SectionTitle,
  TagChip,
  fromLocalInput,
  goldBtn,
  labelClass,
  smallBtn,
  toLocalInput,
} from "@/components/crm/pro/shared"
import { useRouter } from "next/navigation"
import { ROUTES } from "@/lib/routes"

/**
 * The Phase 2/3 working area of a delivered lead (CRM spec C1, C3, C4, D1,
 * D3, D5, D6, D10). Each block is live when its backend is, or in demo mode.
 */
export function LeadWorkspace({ lead, tier, onLeadChanged }: { lead: CrmLeadRow; tier: Tier; onLeadChanged?: (lead: Lead) => void }) {
  const canProps = useCrmFeature("leadProps")
  const canTags = useCrmFeature("tags")
  const canFields = useCrmFeature("customFields")
  const canTasks = useCrmFeature("tasks")
  const canReplies = useCrmFeature("replyTemplates")
  const canTeam = useCrmFeature("team")
  const canCoBroker = useCrmFeature("coBroker")
  const canChat = useCrmFeature("chat")
  const [patchLead, { isLoading: saving }] = usePatchCrmLeadMutation()

  const patch = async (body: CrmLeadPatch, okText?: string) => {
    try {
      const updated = await patchLead({ id: lead.id, body }).unwrap()
      onLeadChanged?.(updated as unknown as Lead)
      if (okText) toast.success(okText)
      return true
    } catch (err) {
      const d = getApiErrorDetails(err)
      toast.error(d?.reason === "REQUIRED_FIELDS" ? `Fill: ${(d.fields as string[]).join(", ")}` : getApiErrorMessage(err) ?? "Couldn't save. Please try again.")
      return false
    }
  }

  return (
    <div className="space-y-6">
      {canProps ? <FollowUpBlock lead={lead} saving={saving} patch={patch} /> : <ComingSoon feature="leadProps" title="Follow-ups and priority" compact />}
      {canTags ? <TagsBlock lead={lead} patch={patch} /> : <ComingSoon feature="tags" title="Tags" compact />}
      {tier !== "M" && (canTeam ? <AssigneeBlock lead={lead} patch={patch} /> : <ComingSoon feature="team" title="Assign to a team member" compact />)}
      {canFields ? <FieldsBlock lead={lead} patch={patch} /> : <ComingSoon feature="customFields" title="Custom fields" compact />}
      {canTasks ? <TasksBlock leadId={lead.id} /> : <ComingSoon feature="tasks" title="Tasks" compact />}
      {canReplies ? <QuickReplyBlock leadId={lead.id} /> : <ComingSoon feature="replyTemplates" title="Quick WhatsApp replies" compact />}
      {tier === "J" && (canCoBroker ? <CoBrokerBlock lead={lead} onLeadChanged={onLeadChanged} /> : <ComingSoon feature="coBroker" title="Co-broker" compact />)}
      {canChat ? <ChatLauncher leadId={lead.id} /> : <ComingSoon feature="chat" title="In-app chat" compact />}
    </div>
  )
}

function FollowUpBlock({ lead, saving, patch }: { lead: CrmLeadRow; saving: boolean; patch: (b: CrmLeadPatch, ok?: string) => Promise<boolean> }) {
  const [when, setWhen] = useState(toLocalInput(lead.followUpAt))
  const [note, setNote] = useState(lead.followUpNote ?? "")
  const id = useId()
  const label = followUpLabel(lead.followUpAt)
  const quick = (hours: number) => {
    const d = new Date(Date.now() + hours * 3_600_000)
    if (hours >= 24) d.setHours(10, 0, 0, 0)
    setWhen(toLocalInput(d.toISOString()))
  }
  return (
    <div className="space-y-3">
      <SectionTitle action={label && <StatusPill tone={label.tone}>{label.text}</StatusPill>}>Follow-up & priority</SectionTitle>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Input id={id} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="h-8 bg-card text-xs" aria-label="Follow-up date and time" />
        <Select value={lead.priority ?? "none"} onValueChange={(v) => patch({ priority: v === "none" ? null : (v as Priority) }, "Priority updated")}>
          <SelectTrigger className="h-8 w-[120px] bg-card text-xs" size="sm" aria-label="Priority">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No priority</SelectItem>
            {(["high", "medium", "low"] as Priority[]).map((p) => (
              <SelectItem key={p} value={p}>
                {PRIORITY_LABEL[p]} priority
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[
          ["In 2 hours", 2],
          ["Tomorrow", 24],
          ["In 3 days", 72],
          ["Next week", 168],
        ].map(([l, h]) => (
          <button key={l} type="button" onClick={() => quick(h as number)} className="border border-brand-border px-2 py-0.5 text-[11px] hover:border-brand-primary/50">
            {l}
          </button>
        ))}
      </div>
      <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="What to do (optional)" className="h-8 bg-card text-xs" aria-label="Follow-up note" />
      <div className="flex gap-2">
        <button
          type="button"
          className={goldBtn}
          disabled={saving || !when}
          onClick={() => patch({ followUpAt: fromLocalInput(when), followUpNote: note.trim() || null }, "Follow-up saved — you'll get a reminder")}
        >
          <span className="relative z-10 flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" /> Save follow-up
          </span>
        </button>
        {lead.followUpAt && (
          <button
            type="button"
            className={smallBtn}
            disabled={saving}
            onClick={async () => {
              if (await patch({ followUpAt: null, followUpNote: null }, "Follow-up cleared")) {
                setWhen("")
                setNote("")
              }
            }}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

function TagsBlock({ lead, patch }: { lead: CrmLeadRow; patch: (b: CrmLeadPatch, ok?: string) => Promise<boolean> }) {
  const { data: tags = [] } = useGetTagsQuery()
  const current = tags.filter((t) => lead.tagIds.includes(t._id))
  const available = tags.filter((t) => !lead.tagIds.includes(t._id))
  return (
    <div className="space-y-2">
      <SectionTitle>Tags</SectionTitle>
      <div className="flex flex-wrap items-center gap-1.5">
        {current.length === 0 && <span className="text-[11px] text-brand-muted-foreground">No tags yet.</span>}
        {current.map((t) => (
          <TagChip key={t._id} tag={t} onRemove={() => patch({ tagIds: lead.tagIds.filter((x) => x !== t._id) })} />
        ))}
        {available.length > 0 && lead.tagIds.length < 10 && (
          <Select value="" onValueChange={(v) => patch({ tagIds: [...lead.tagIds, v] })}>
            <SelectTrigger className="h-6 w-[110px] bg-card text-[11px]" size="sm" aria-label="Add a tag">
              <SelectValue placeholder="+ Add tag" />
            </SelectTrigger>
            <SelectContent>
              {available.map((t) => (
                <SelectItem key={t._id} value={t._id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  )
}

function AssigneeBlock({ lead, patch }: { lead: CrmLeadRow; patch: (b: CrmLeadPatch, ok?: string) => Promise<boolean> }) {
  const { data } = useGetTeamQuery()
  const members = (data?.members ?? []).filter((m) => m.status === "active")
  return (
    <div className="space-y-2">
      <SectionTitle>
        <span className="flex items-center gap-1">
          <Users className="h-3 w-3" /> Assigned to
        </span>
      </SectionTitle>
      <Select value={lead.assigneeId ?? "none"} onValueChange={(v) => patch({ assigneeId: v === "none" ? null : v }, "Assignment updated")}>
        <SelectTrigger className="h-8 bg-card text-xs" size="sm" aria-label="Assign to">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Unassigned</SelectItem>
          {members.map((m) => (
            <SelectItem key={m._id} value={m._id}>
              {m.name} · {m.role}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function FieldsBlock({ lead, patch }: { lead: CrmLeadRow; patch: (b: CrmLeadPatch, ok?: string) => Promise<boolean> }) {
  const { data: fields = [] } = useGetFieldsQuery()
  if (fields.length === 0) return null
  return (
    <div className="space-y-2">
      <SectionTitle>Details</SectionTitle>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f._id} className="space-y-1">
            <div className="text-[11px] text-brand-secondary/70">
              {f.label}
              {f.required && <span className="text-red-500"> *</span>}
            </div>
            <CustomFieldInput
              field={f}
              value={lead.customFields[f.key]}
              onCommit={(v: CustomFieldValue) => {
                const before = lead.customFields[f.key] ?? null
                if (JSON.stringify(before) !== JSON.stringify(v)) void patch({ customFields: { [f.key]: v } })
              }}
            />
          </div>
        ))}
      </div>
      <p className="text-[10px] text-brand-muted-foreground">* Needed before a lead can be marked Won.</p>
    </div>
  )
}

function TasksBlock({ leadId }: { leadId: string }) {
  const { data: tasks = [], isLoading } = useGetLeadTasksQuery(leadId)
  const [addTask, { isLoading: adding }] = useAddLeadTaskMutation()
  const [updateTask] = useUpdateTaskMutation()
  const [deleteTask] = useDeleteTaskMutation()
  const [title, setTitle] = useState("")
  const [due, setDue] = useState("")
  const add = async () => {
    const t = title.trim()
    if (!t) return
    try {
      await addTask({ leadId, title: t, dueAt: fromLocalInput(due) }).unwrap()
      setTitle("")
      setDue("")
    } catch (err) {
      toast.error(getApiErrorMessage(err) ?? "Couldn't add the task.")
    }
  }
  return (
    <div className="space-y-2">
      <SectionTitle>Tasks</SectionTitle>
      <div className="flex gap-2">
        <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="e.g. Send floor plan" className="h-8 bg-card text-xs" aria-label="New task" />
        <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="h-8 w-[150px] bg-card text-[11px]" aria-label="Task due" />
        <button type="button" onClick={add} disabled={adding || !title.trim()} className={smallBtn} aria-label="Add task">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      {isLoading && <p className="text-[11px] text-brand-muted-foreground">Loading tasks…</p>}
      <ul className="space-y-1">
        {tasks.map((t) => {
          const overdue = !t.doneAt && t.dueAt && new Date(t.dueAt).getTime() < Date.now()
          return (
            <li key={t._id} className="flex items-center gap-2 border border-brand-border bg-card px-2 py-1.5">
              <button
                type="button"
                onClick={() => updateTask({ id: t._id, body: { done: !t.doneAt } })}
                aria-label={t.doneAt ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`}
                className={cn("grid h-4 w-4 shrink-0 place-items-center border", t.doneAt ? "border-emerald-500 bg-emerald-500 text-white" : "border-brand-border")}
              >
                {t.doneAt && <Check className="h-3 w-3" />}
              </button>
              <div className="min-w-0 flex-1">
                <div className={cn("truncate text-xs", t.doneAt && "text-brand-muted-foreground line-through")}>{t.title}</div>
                {t.dueAt && (
                  <div className={cn("text-[10px]", overdue ? "font-semibold text-red-500" : "text-brand-muted-foreground")}>
                    {overdue ? "Overdue · " : "Due "}
                    {new Date(t.dueAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => deleteTask(t._id)} aria-label={`Delete task ${t.title}`} className="text-brand-secondary/40 hover:text-red-500">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          )
        })}
        {!isLoading && tasks.length === 0 && <li className="text-[11px] text-brand-muted-foreground">No tasks yet.</li>}
      </ul>
    </div>
  )
}

function QuickReplyBlock({ leadId }: { leadId: string }) {
  const { data: templates = [] } = useGetReplyTemplatesQuery()
  const [makeLink, { isLoading }] = useWhatsappLinkMutation()
  const whatsapp = templates.filter((t) => t.kind === "whatsapp")
  const scripts = templates.filter((t) => t.kind === "script")
  const [script, setScript] = useState<string | null>(null)
  const open = async (templateId: string) => {
    // Open the tab first (inside the click) so pop-up blockers allow it.
    const tab = window.open("about:blank", "_blank")
    try {
      const { url } = await makeLink({ id: leadId, templateId }).unwrap()
      if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch (err) {
      tab?.close()
      toast.error(getApiErrorMessage(err) ?? "Couldn't open WhatsApp.")
    }
  }
  return (
    <div className="space-y-2">
      <SectionTitle>Quick replies</SectionTitle>
      <div className="flex flex-wrap gap-1.5">
        {whatsapp.map((t) => (
          <button key={t._id} type="button" disabled={isLoading} onClick={() => open(t._id)} className={smallBtn}>
            <Send className="h-3 w-3 text-emerald-600" /> {t.name}
          </button>
        ))}
        {scripts.map((t) => (
          <button key={t._id} type="button" onClick={() => setScript(script === t._id ? null : t._id)} className={smallBtn}>
            📋 {t.name}
          </button>
        ))}
        {templates.length === 0 && <span className="text-[11px] text-brand-muted-foreground">Add templates in Customize CRM → Quick replies.</span>}
      </div>
      {script && (
        <div className="whitespace-pre-wrap border border-brand-border bg-brand-tertiary/40 p-2 text-[11px] text-brand-secondary/80">
          {templates.find((t) => t._id === script)?.body}
        </div>
      )}
    </div>
  )
}

function CoBrokerBlock({ lead, onLeadChanged }: { lead: CrmLeadRow; onLeadChanged?: (lead: Lead) => void }) {
  const [add, { isLoading: adding }] = useAddCoBrokerMutation()
  const [remove, { isLoading: removing }] = useRemoveCoBrokerMutation()
  const [mobile, setMobile] = useState("")
  return (
    <div className="space-y-2">
      <SectionTitle>
        <span className="flex items-center gap-1">
          <UserCheck className="h-3 w-3" /> Co-broker
        </span>
      </SectionTitle>
      {lead.coBrokerName ? (
        <div className="flex items-center justify-between border border-brand-border bg-card px-3 py-2 text-xs">
          <span>{lead.coBrokerName} can view and update this lead.</span>
          <button
            type="button"
            className={smallBtn}
            disabled={removing}
            onClick={async () => {
              const l = await remove(lead.id).unwrap().catch(() => null)
              if (l) onLeadChanged?.(l as unknown as Lead)
            }}
          >
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Input value={mobile} inputMode="numeric" maxLength={14} onChange={(e) => setMobile(e.target.value)} placeholder="Co-broker's mobile (Jupiter member)" className="h-8 bg-card text-xs" aria-label="Co-broker mobile" />
          <button
            type="button"
            className={smallBtn}
            disabled={adding || mobile.replace(/\D/g, "").length < 10}
            onClick={async () => {
              try {
                const l = await add({ id: lead.id, mobile }).unwrap()
                onLeadChanged?.(l as unknown as Lead)
                setMobile("")
                toast.success("Co-broker added")
              } catch (err) {
                toast.error(getApiErrorMessage(err) ?? "Couldn't add the co-broker.")
              }
            }}
          >
            Add
          </button>
        </div>
      )}
      <p className="text-[10px] text-brand-muted-foreground">One co-broker per lead. Access only — no commission is tracked.</p>
    </div>
  )
}

function ChatLauncher({ leadId }: { leadId: string }) {
  const [openThread, { isLoading }] = useOpenChatThreadMutation()
  const router = useRouter()
  return (
    <div className="space-y-2">
      <div className={labelClass}>Chat</div>
      <button
        type="button"
        disabled={isLoading}
        className={smallBtn}
        onClick={async () => {
          try {
            const t = await openThread(leadId).unwrap()
            router.push(`${ROUTES.dashboard}?tab=messages&thread=${t._id}`)
          } catch (err) {
            toast.error(getApiErrorMessage(err) ?? "Couldn't open the chat.")
          }
        }}
      >
        <MessageCircle className="h-3.5 w-3.5" /> Message the buyer in VXP
      </button>
    </div>
  )
}
