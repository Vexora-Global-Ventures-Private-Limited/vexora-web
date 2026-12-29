"use client"

import { useState } from "react"
import { History, Plus, Trash2, Zap } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getApiErrorMessage } from "@/lib/api-error"
import type { Tier } from "@/lib/nav-store"
import type { CrmRule, RuleActionType, RuleTriggerType } from "@/lib/crm/types"
import {
  useCreateRuleMutation,
  useDeleteRuleMutation,
  useGetRuleRunsQuery,
  useGetRulesQuery,
  useGetStagesFullQuery,
  useGetTagsQuery,
  useGetTeamQuery,
  useUpdateRuleMutation,
} from "@/store/api/crmApi"
import { CHANNELS, CHANNEL_LABEL, MERCURY_STATUSES, MERCURY_STATUS_LABEL, PRIORITY_LABEL, timeAgo } from "@/components/crm/crm-lead"
import { StatusPill } from "@/components/dashboard/status-pill"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { goldBtn, labelClass, panelClass, smallBtn } from "@/components/crm/pro/shared"

const TRIGGER_LABEL: Record<RuleTriggerType, string> = {
  lead_created: "A new lead arrives",
  stage_changed: "A lead moves to a stage",
  status_changed: "A lead's status changes",
  call_completed: "A masked call ends",
  no_activity: "A lead goes quiet for some days",
  follow_up_overdue: "A follow-up becomes overdue",
}

const ACTION_LABEL: Record<RuleActionType, string> = {
  move_stage: "Move to stage",
  set_status: "Set status",
  add_tags: "Add tag",
  remove_tags: "Remove tag",
  set_priority: "Set priority",
  set_follow_up: "Set a follow-up in…",
  add_task: "Add a task",
  assign: "Assign to",
  notify: "Send me a reminder",
}

type Draft = Omit<CrmRule, "_id" | "runCount" | "lastRunAt">
const EMPTY: Draft = { name: "", enabled: true, trigger: { type: "lead_created" }, conditions: [], actions: [{ type: "set_priority", value: "high" }] }

/** Plain-English summary of a rule. */
function describe(rule: Draft, names: { stage: (id: string) => string; tag: (id: string) => string; member: (id: string) => string }) {
  const when = TRIGGER_LABEL[rule.trigger.type] + (rule.trigger.stageId ? ` (${names.stage(rule.trigger.stageId)})` : "") + (rule.trigger.days ? ` (${rule.trigger.days} days)` : "")
  const cond = rule.conditions
    .map((c) => (c.field === "channel" && Array.isArray(c.value) ? `channel is ${(c.value as string[]).map((v) => CHANNEL_LABEL[v as keyof typeof CHANNEL_LABEL]).join(" or ")}` : `${c.field} ${c.op} ${String(c.value ?? "")}`))
    .join(" and ")
  const acts = rule.actions
    .map((a) => {
      switch (a.type) {
        case "move_stage":
          return `move to ${names.stage(String(a.value))}`
        case "add_tags":
        case "remove_tags":
          return `${a.type === "add_tags" ? "tag" : "untag"} ${((a.value as string[]) ?? []).map(names.tag).join(", ")}`
        case "set_priority":
          return `priority ${a.value}`
        case "set_follow_up":
          return `follow up in ${(a.value as { inHours?: number })?.inHours ?? 24}h`
        case "add_task":
          return `task “${(a.value as { title?: string })?.title ?? "Follow up"}”`
        case "assign":
          return a.value === "round_robin" ? "assign in turn" : `assign to ${names.member(String(a.value))}`
        case "notify":
          return "remind me"
        case "set_status":
          return `status ${MERCURY_STATUS_LABEL[a.value as keyof typeof MERCURY_STATUS_LABEL] ?? a.value}`
      }
    })
    .join(", ")
  return `When ${when.toLowerCase()}${cond ? `, if ${cond}` : ""} → ${acts}.`
}

/** Automation rules (CRM spec D4). */
export function RulesEditor({ tier, max }: { tier: Tier; max: number }) {
  const kanban = tier === "J" || tier === "V"
  const { data: rules = [], isLoading } = useGetRulesQuery()
  const { data: stages = [] } = useGetStagesFullQuery(undefined, { skip: !kanban })
  const { data: tags = [] } = useGetTagsQuery()
  const { data: team } = useGetTeamQuery(undefined, { skip: !kanban })
  const [createRule, { isLoading: creating }] = useCreateRuleMutation()
  const [updateRule] = useUpdateRuleMutation()
  const [deleteRule] = useDeleteRuleMutation()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [runsFor, setRunsFor] = useState<string | null>(null)
  const names = {
    stage: (id: string) => stages.find((s) => s._id === id)?.name ?? "a stage",
    tag: (id: string) => tags.find((t) => t._id === id)?.name ?? "a tag",
    member: (id: string) => team?.members.find((m) => m._id === id)?.name ?? "a member",
  }
  // Mercury: no stage moves or assignment (spec §10).
  const actionTypes = (Object.keys(ACTION_LABEL) as RuleActionType[]).filter((a) => (kanban ? a !== "set_status" : a !== "move_stage" && a !== "assign"))
  const triggerTypes = (Object.keys(TRIGGER_LABEL) as RuleTriggerType[]).filter((t) => (kanban ? t !== "status_changed" : t !== "stage_changed"))
  const setAction = (i: number, patch: Partial<Draft["actions"][number]>) =>
    setDraft({ ...draft, actions: draft.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
  const channelCond = draft.conditions.find((c) => c.field === "channel")

  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">
        Let VXP do the routine work: <i>when</i> something happens, <i>if</i> it matches, <i>do</i> these steps. Rules never trigger each other. Up to {max} rules.
      </p>
      {isLoading && <p className="text-sm text-brand-muted-foreground">Loading rules…</p>}
      <ul className="space-y-2">
        {rules.map((r) => (
          <li key={r._id} className={cn(panelClass, "space-y-2 p-3")}>
            <div className="flex flex-wrap items-center gap-3">
              <Zap className={cn("h-4 w-4", r.enabled ? "text-amber-500" : "text-brand-secondary/30")} />
              <b className="text-sm">{r.name}</b>
              <StatusPill tone={r.enabled ? "success" : "neutral"}>{r.enabled ? "On" : "Off"}</StatusPill>
              <span className="text-[11px] text-brand-muted-foreground">
                ran {r.runCount}×{r.lastRunAt ? ` · last ${timeAgo(r.lastRunAt)}` : ""}
              </span>
              <div className="ml-auto flex items-center gap-3">
                <Switch checked={r.enabled} onCheckedChange={(v) => updateRule({ id: r._id, body: { enabled: v } })} aria-label={`${r.name} on or off`} />
                <button type="button" aria-label={`History of ${r.name}`} onClick={() => setRunsFor(runsFor === r._id ? null : r._id)} className="text-brand-secondary/50 hover:text-brand-secondary">
                  <History className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Delete ${r.name}`} onClick={() => deleteRule(r._id)} className="text-brand-secondary/40 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="text-xs text-brand-secondary/70">{describe(r, names)}</p>
            {runsFor === r._id && <RuleRuns ruleId={r._id} />}
          </li>
        ))}
        {!isLoading && rules.length === 0 && <li className="text-sm text-brand-muted-foreground">No rules yet.</li>}
      </ul>

      <div className={cn(panelClass, "space-y-3")}>
        <div className={labelClass}>New rule</div>
        <Input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name, e.g. Callbacks are urgent" className="h-8 bg-card text-sm" aria-label="Rule name" />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <b>When</b>
          <Select value={draft.trigger.type} onValueChange={(v) => setDraft({ ...draft, trigger: { type: v as RuleTriggerType, ...(v === "no_activity" ? { days: 3 } : {}) } })}>
            <SelectTrigger className="h-8 w-[240px] bg-card text-xs" size="sm" aria-label="Trigger">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {triggerTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {TRIGGER_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {draft.trigger.type === "stage_changed" && (
            <Select value={draft.trigger.stageId ?? "any"} onValueChange={(v) => setDraft({ ...draft, trigger: { ...draft.trigger, stageId: v === "any" ? undefined : v } })}>
              <SelectTrigger className="h-8 w-[150px] bg-card text-xs" size="sm" aria-label="Into stage">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">any stage</SelectItem>
                {stages.map((s) => (
                  <SelectItem key={s._id} value={s._id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {draft.trigger.type === "no_activity" && (
            <Input type="number" min={1} max={60} value={draft.trigger.days ?? 3} onChange={(e) => setDraft({ ...draft, trigger: { ...draft.trigger, days: Number(e.target.value) } })} className="h-8 w-20 bg-card text-xs" aria-label="Days" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <b>If</b> the channel is
          {CHANNELS.map((c) => {
            const on = Array.isArray(channelCond?.value) && (channelCond!.value as string[]).includes(c)
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  const cur = (channelCond?.value as string[]) ?? []
                  const next = on ? cur.filter((x) => x !== c) : [...cur, c]
                  setDraft({ ...draft, conditions: next.length ? [{ field: "channel", op: "in", value: next }] : [] })
                }}
                className={cn("border px-2 py-0.5 text-[11px]", on ? "border-brand-primary bg-brand-primary/10 font-semibold" : "border-brand-border")}
              >
                {CHANNEL_LABEL[c]}
              </button>
            )
          })}
          <span className="text-[11px] text-brand-muted-foreground">(none selected = any)</span>
        </div>
        <div className="space-y-2">
          <b className="text-sm">Then</b>
          {draft.actions.map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Select value={a.type} onValueChange={(v) => setAction(i, { type: v as RuleActionType, value: undefined })}>
                <SelectTrigger className="h-8 w-[190px] bg-card text-xs" size="sm" aria-label={`Action ${i + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {actionTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {ACTION_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ActionValue
                action={a}
                onChange={(value) => setAction(i, { value })}
                stages={stages.map((s) => ({ id: s._id, label: s.name }))}
                tags={tags.map((t) => ({ id: t._id, label: t.name }))}
                members={(team?.members ?? []).map((m) => ({ id: m._id, label: m.name }))}
              />
              {draft.actions.length > 1 && (
                <button type="button" aria-label="Remove step" onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_, j) => j !== i) })} className="text-brand-secondary/40 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {draft.actions.length < 5 && (
            <button type="button" className={smallBtn} onClick={() => setDraft({ ...draft, actions: [...draft.actions, { type: "add_task", value: { title: "Follow up" } }] })}>
              <Plus className="h-3.5 w-3.5" /> Add a step
            </button>
          )}
        </div>
        <p className="text-xs text-brand-secondary/70">{describe(draft, names)}</p>
        <button
          type="button"
          className={goldBtn}
          disabled={creating || !draft.name.trim()}
          onClick={async () => {
            try {
              await createRule({ ...draft, name: draft.name.trim() }).unwrap()
              setDraft(EMPTY)
              toast.success("Rule created")
            } catch (err) {
              toast.error(getApiErrorMessage(err) ?? "Couldn't create the rule.")
            }
          }}
        >
          <span className="relative z-10">Create rule</span>
        </button>
      </div>
    </div>
  )
}

type Opt = { id: string; label: string }
function ActionValue({ action, onChange, stages, tags, members }: { action: Draft["actions"][number]; onChange: (v: unknown) => void; stages: Opt[]; tags: Opt[]; members: Opt[] }) {
  const pick = (opts: Opt[], value: string | undefined, set: (v: string) => void, label: string) => (
    <Select value={value ?? ""} onValueChange={set}>
      <SelectTrigger className="h-8 w-[170px] bg-card text-xs" size="sm" aria-label={label}>
        <SelectValue placeholder="Choose…" />
      </SelectTrigger>
      <SelectContent>
        {opts.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  switch (action.type) {
    case "move_stage":
      return pick(stages, action.value as string, onChange, "Stage")
    case "set_status":
      return pick(MERCURY_STATUSES.map((s) => ({ id: s, label: MERCURY_STATUS_LABEL[s] })), action.value as string, onChange, "Status")
    case "add_tags":
    case "remove_tags":
      return pick(tags, (action.value as string[] | undefined)?.[0], (v) => onChange([v]), "Tag")
    case "set_priority":
      return pick((["high", "medium", "low"] as const).map((p) => ({ id: p, label: PRIORITY_LABEL[p] })), action.value as string, onChange, "Priority")
    case "set_follow_up":
      return pick(
        [
          { id: "2", label: "2 hours" },
          { id: "24", label: "1 day" },
          { id: "72", label: "3 days" },
          { id: "168", label: "1 week" },
        ],
        String((action.value as { inHours?: number })?.inHours ?? ""),
        (v) => onChange({ inHours: Number(v) }),
        "Follow up in",
      )
    case "add_task":
      return (
        <Input
          value={(action.value as { title?: string })?.title ?? ""}
          maxLength={120}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="Task title"
          className="h-8 w-[200px] bg-card text-xs"
          aria-label="Task title"
        />
      )
    case "assign":
      return pick([{ id: "round_robin", label: "Agents in turn" }, ...members], action.value as string, onChange, "Assign to")
    case "notify":
      return <span className="text-[11px] text-brand-muted-foreground">in-app reminder</span>
  }
}

function RuleRuns({ ruleId }: { ruleId: string }) {
  const { data: runs = [], isLoading } = useGetRuleRunsQuery(ruleId)
  if (isLoading) return <p className="text-[11px] text-brand-muted-foreground">Loading history…</p>
  if (runs.length === 0) return <p className="text-[11px] text-brand-muted-foreground">Hasn&apos;t run yet.</p>
  return (
    <ul className="max-h-40 space-y-1 overflow-y-auto border-t border-brand-border pt-2 text-[11px]">
      {runs.slice(0, 20).map((r) => (
        <li key={r._id} className="flex gap-2">
          <StatusPill tone={r.status === "ok" ? "success" : r.status === "error" ? "danger" : "neutral"}>{r.status}</StatusPill>
          <span>{r.actionsApplied.join(", ").replace(/_/g, " ") || "conditions didn't match"}</span>
          <span className="ml-auto text-brand-muted-foreground">{timeAgo(r.at)}</span>
        </li>
      ))}
    </ul>
  )
}
