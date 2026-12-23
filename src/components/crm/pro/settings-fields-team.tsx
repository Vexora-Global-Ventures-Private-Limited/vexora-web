"use client"

import { useState } from "react"
import { Trash2, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getApiErrorDetails, getApiErrorMessage } from "@/lib/api-error"
import { TEMPLATE_PLACEHOLDERS, type CrmFieldType, type CrmSettings, type ReplyTemplate } from "@/lib/crm/types"
import {
  useCreateFieldMutation,
  useCreateReplyTemplateMutation,
  useDeleteFieldMutation,
  useDeleteReplyTemplateMutation,
  useGetCrmSettingsQuery,
  useGetFieldsQuery,
  useGetReplyTemplatesQuery,
  useGetTeamQuery,
  useInviteMemberMutation,
  useRemoveMemberMutation,
  useRevokeInviteMutation,
  useUpdateCrmSettingsMutation,
  useUpdateFieldMutation,
  useUpdateMemberMutation,
  useUpdateReplyTemplateMutation,
} from "@/store/api/crmApi"
import { StatusPill } from "@/components/dashboard/status-pill"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { goldBtn, labelClass, panelClass } from "@/components/crm/pro/shared"

const FIELD_TYPE_LABEL: Record<CrmFieldType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  select: "Dropdown (one)",
  multiselect: "Dropdown (many)",
  boolean: "Yes / No",
}

/** Custom lead fields (CRM spec D1). */
export function FieldsEditor({ max }: { max: number }) {
  const { data: fields = [], isLoading } = useGetFieldsQuery()
  const [createField, { isLoading: creating }] = useCreateFieldMutation()
  const [updateField] = useUpdateFieldMutation()
  const [deleteField] = useDeleteFieldMutation()
  const [label, setLabel] = useState("")
  const [type, setType] = useState<CrmFieldType>("text")
  const [options, setOptions] = useState("")
  const [required, setRequired] = useState(false)
  const needsOptions = type === "select" || type === "multiselect"
  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">
        Add your own fields to every lead — budget, configuration wanted, loan needed… Required fields must be filled before a lead is marked <b>Won</b>. Up to {max} fields.
      </p>
      {isLoading && <p className="text-sm text-brand-muted-foreground">Loading fields…</p>}
      <ul className="space-y-2">
        {fields.map((f) => (
          <li key={f._id} className={cn(panelClass, "flex flex-wrap items-center gap-3 p-3")}>
            <Input
              defaultValue={f.label}
              maxLength={40}
              aria-label={`Label of ${f.label}`}
              className="h-8 w-48 bg-card text-sm"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== f.label) updateField({ id: f._id, body: { label: v } })
              }}
            />
            <StatusPill tone="neutral">{FIELD_TYPE_LABEL[f.type]}</StatusPill>
            {f.options && <span className="max-w-[260px] truncate text-[11px] text-brand-muted-foreground">{f.options.join(" · ")}</span>}
            <label className="flex items-center gap-1.5 text-xs">
              <Switch checked={f.required} onCheckedChange={(v) => updateField({ id: f._id, body: { required: v } })} aria-label={`${f.label} required`} />
              Required
            </label>
            <span className="text-[10px] text-brand-muted-foreground">key: {f.key}</span>
            <button type="button" aria-label={`Remove field ${f.label}`} onClick={() => deleteField(f._id)} className="ml-auto text-brand-secondary/40 hover:text-red-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className={cn(panelClass, "space-y-3")}>
        <div className={labelClass}>New field</div>
        <div className="flex flex-wrap items-center gap-3">
          <Input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Budget (₹)" className="h-8 w-48 bg-card text-sm" aria-label="Field label" />
          <Select value={type} onValueChange={(v) => setType(v as CrmFieldType)}>
            <SelectTrigger className="h-8 w-[170px] bg-card text-xs" size="sm" aria-label="Field type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(FIELD_TYPE_LABEL) as CrmFieldType[]).map((t) => (
                <SelectItem key={t} value={t}>
                  {FIELD_TYPE_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-1.5 text-xs">
            <Switch checked={required} onCheckedChange={setRequired} aria-label="Required" /> Required
          </label>
        </div>
        {needsOptions && (
          <Input value={options} onChange={(e) => setOptions(e.target.value)} placeholder="Options, separated by commas: 1 BHK, 2 BHK, 3 BHK" className="h-8 bg-card text-sm" aria-label="Options" />
        )}
        <button
          type="button"
          className={goldBtn}
          disabled={creating || !label.trim() || (needsOptions && !options.trim())}
          onClick={async () => {
            try {
              await createField({
                label: label.trim(),
                type,
                required,
                ...(needsOptions ? { options: options.split(",").map((o) => o.trim()).filter(Boolean) } : {}),
              }).unwrap()
              setLabel("")
              setOptions("")
              setRequired(false)
              toast.success("Field added")
            } catch (err) {
              toast.error(getApiErrorMessage(err) ?? "Couldn't add the field.")
            }
          }}
        >
          <span className="relative z-10">Add field</span>
        </button>
      </div>
    </div>
  )
}

/** Quick-reply templates (CRM spec D3). */
export function TemplatesEditor() {
  const { data: templates = [], isLoading } = useGetReplyTemplatesQuery()
  const [createT, { isLoading: creating }] = useCreateReplyTemplateMutation()
  const [updateT] = useUpdateReplyTemplateMutation()
  const [deleteT] = useDeleteReplyTemplateMutation()
  const [draft, setDraft] = useState<Omit<ReplyTemplate, "_id">>({ name: "", kind: "whatsapp", body: "" })
  const err = (e: unknown) => {
    const d = getApiErrorDetails(e)
    return d?.reason === "UNKNOWN_PLACEHOLDER" ? `Unknown placeholder: ${(d.placeholders as string[]).map((p) => `{{${p}}}`).join(", ")}` : getApiErrorMessage(e) ?? "Couldn't save."
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">
        Saved WhatsApp replies open WhatsApp with the message filled in. Call scripts are notes you read during a call. Placeholders:{" "}
        {TEMPLATE_PLACEHOLDERS.map((p) => (
          <code key={p} className="mr-1 bg-brand-tertiary px-1 text-[11px]">{`{{${p}}}`}</code>
        ))}
      </p>
      {isLoading && <p className="text-sm text-brand-muted-foreground">Loading templates…</p>}
      <ul className="space-y-2">
        {templates.map((t) => (
          <li key={t._id} className={cn(panelClass, "space-y-2 p-3")}>
            <div className="flex items-center gap-2">
              <b className="text-sm">{t.name}</b>
              <StatusPill tone={t.kind === "whatsapp" ? "success" : "neutral"}>{t.kind === "whatsapp" ? "WhatsApp" : "Call script"}</StatusPill>
              <button type="button" aria-label={`Delete ${t.name}`} onClick={() => deleteT(t._id)} className="ml-auto text-brand-secondary/40 hover:text-red-500">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <Textarea
              defaultValue={t.body}
              maxLength={1000}
              aria-label={`Text of ${t.name}`}
              className="min-h-16 bg-card text-sm"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== t.body) updateT({ id: t._id, body: { body: v } }).unwrap().catch((e2) => toast.error(err(e2)))
              }}
            />
          </li>
        ))}
      </ul>
      <div className={cn(panelClass, "space-y-3")}>
        <div className={labelClass}>New template</div>
        <div className="flex flex-wrap gap-3">
          <Input value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" className="h-8 w-48 bg-card text-sm" aria-label="Template name" />
          <Select value={draft.kind} onValueChange={(v) => setDraft({ ...draft, kind: v as ReplyTemplate["kind"] })}>
            <SelectTrigger className="h-8 w-[150px] bg-card text-xs" size="sm" aria-label="Template kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="whatsapp">WhatsApp reply</SelectItem>
              <SelectItem value="script">Call script</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Textarea value={draft.body} maxLength={1000} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Hi {{buyerName}}, thanks for your interest in {{listingTitle}}…" className="min-h-20 bg-card text-sm" aria-label="Template text" />
        <button
          type="button"
          className={goldBtn}
          disabled={creating || !draft.name.trim() || !draft.body.trim()}
          onClick={async () => {
            try {
              await createT({ ...draft, name: draft.name.trim(), body: draft.body.trim() }).unwrap()
              setDraft({ name: "", kind: "whatsapp", body: "" })
              toast.success("Template saved")
            } catch (e) {
              toast.error(err(e))
            }
          }}
        >
          <span className="relative z-10">Save template</span>
        </button>
      </div>
    </div>
  )
}

/** Team members and invites (CRM spec D5). Jupiter and Venus. */
export function TeamPanel({ max }: { max: number }) {
  const { data, isLoading } = useGetTeamQuery()
  const [invite, { isLoading: inviting }] = useInviteMemberMutation()
  const [revoke] = useRevokeInviteMutation()
  const [updateMember] = useUpdateMemberMutation()
  const [removeMember] = useRemoveMemberMutation()
  const [form, setForm] = useState({ name: "", contact: "", role: "agent" as "agent" | "manager" })
  const members = data?.members ?? []
  const invites = data?.invites ?? []
  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">
        Invite your staff to work leads with you. <b>Managers</b> see every lead and can assign them; <b>agents</b> see only leads assigned to them. Up to {max} members.
      </p>
      {isLoading && <p className="text-sm text-brand-muted-foreground">Loading team…</p>}
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m._id} className={cn(panelClass, "flex flex-wrap items-center gap-3 p-3")}>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{m.name}</div>
              <div className="text-[11px] text-brand-muted-foreground">
                {m.mobileMasked} · {m.assignedOpenLeads} open leads
              </div>
            </div>
            {m.role === "owner" ? (
              <StatusPill tone="info">Owner</StatusPill>
            ) : (
              <>
                <Select value={m.role} onValueChange={(v) => updateMember({ id: m._id, body: { role: v as "agent" | "manager" } })}>
                  <SelectTrigger className="h-8 w-[120px] bg-card text-xs" size="sm" aria-label={`Role of ${m.name}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manager">Manager</SelectItem>
                    <SelectItem value="agent">Agent</SelectItem>
                  </SelectContent>
                </Select>
                <label className="flex items-center gap-1.5 text-xs">
                  <Switch checked={m.status === "active"} onCheckedChange={(v) => updateMember({ id: m._id, body: { status: v ? "active" : "disabled" } })} aria-label={`${m.name} active`} /> Active
                </label>
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  onClick={async () => {
                    await removeMember(m._id)
                    toast.success(`${m.name} removed — their open leads are now unassigned`)
                  }}
                  className="ml-auto text-brand-secondary/40 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {invites.length > 0 && (
        <div className="space-y-2">
          <div className={labelClass}>Pending invites</div>
          {invites.map((i) => (
            <div key={i._id} className="flex flex-wrap items-center gap-3 border border-dashed border-brand-border px-3 py-2 text-xs">
              <b>{i.name}</b> {i.destinationMasked} · {i.role} · expires {new Date(i.expiresAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
              {i.demoJoinToken && (
                <a href={`/team/join?token=${encodeURIComponent(i.demoJoinToken)}`} className="font-semibold text-violet-700 underline">
                  Open invite link (demo)
                </a>
              )}
              <button type="button" className="ml-auto text-red-600 hover:underline" onClick={() => revoke(i._id)}>
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
      <div className={cn(panelClass, "flex flex-wrap items-center gap-3")}>
        <Input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className="h-8 w-40 bg-card text-sm" aria-label="Invitee name" />
        <Input value={form.contact} maxLength={80} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="Mobile or email" className="h-8 w-52 bg-card text-sm" aria-label="Invitee mobile or email" />
        <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as "agent" | "manager" })}>
          <SelectTrigger className="h-8 w-[120px] bg-card text-xs" size="sm" aria-label="Invitee role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="agent">Agent</SelectItem>
            <SelectItem value="manager">Manager</SelectItem>
          </SelectContent>
        </Select>
        <button
          type="button"
          className={goldBtn}
          disabled={inviting || !form.name.trim() || !form.contact.trim()}
          onClick={async () => {
            const c = form.contact.trim()
            const isEmail = c.includes("@")
            try {
              await invite({ name: form.name.trim(), role: form.role, ...(isEmail ? { email: c } : { mobile: c.replace(/\D/g, "").slice(-10) }) }).unwrap()
              setForm({ name: "", contact: "", role: "agent" })
              toast.success("Invite sent — it's valid for 7 days")
            } catch (err) {
              toast.error(getApiErrorMessage(err) ?? "Couldn't send the invite.")
            }
          }}
        >
          <span className="relative z-10 flex items-center gap-1">
            <UserPlus className="h-3.5 w-3.5" /> Invite
          </span>
        </button>
      </div>
    </div>
  )
}

/** Reminders, assignment and stale-lead settings (CRM spec D5 settings). */
export function GeneralSettings({ showAssignment }: { showAssignment: boolean }) {
  const { data: s } = useGetCrmSettingsQuery()
  const [update] = useUpdateCrmSettingsMutation()
  if (!s) return <p className="text-sm text-brand-muted-foreground">Loading settings…</p>
  const save = (body: Partial<CrmSettings>) => update(body).unwrap().catch((err) => toast.error(getApiErrorMessage(err) ?? "Couldn't save."))
  return (
    <div className="space-y-4">
      <div className={cn(panelClass, "space-y-3")}>
        <div className={labelClass}>Reminders</div>
        <p className="text-xs text-brand-secondary/70">Follow-up, task and preferred-time reminders. In-app reminders are always on.</p>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked disabled aria-label="In-app reminders" /> In-app
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={s.reminderChannels.email} onCheckedChange={(v) => save({ reminderChannels: { ...s.reminderChannels, email: v } })} aria-label="Email reminders" /> Email
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={s.reminderChannels.whatsapp} onCheckedChange={(v) => save({ reminderChannels: { ...s.reminderChannels, whatsapp: v } })} aria-label="WhatsApp reminders" /> WhatsApp
          </label>
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Remind me
          <Select value={String(s.reminderLeadMinutes)} onValueChange={(v) => save({ reminderLeadMinutes: Number(v) })}>
            <SelectTrigger className="h-8 w-[140px] bg-card text-xs" size="sm" aria-label="Reminder lead time">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 15, 30, 60, 120, 1440].map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {m === 0 ? "at the time" : m < 60 ? `${m} min before` : m === 1440 ? "1 day before" : `${m / 60} h before`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>
      <div className={cn(panelClass, "space-y-2")}>
        <div className={labelClass}>Quiet leads</div>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Flag a lead as quiet after
          <Input
            type="number"
            min={1}
            max={60}
            defaultValue={s.staleLeadDays}
            className="h-8 w-20 bg-card text-sm"
            aria-label="Days without activity"
            onBlur={(e) => {
              const v = Number(e.target.value)
              if (v >= 1 && v <= 60 && v !== s.staleLeadDays) save({ staleLeadDays: v })
            }}
          />
          days without activity (daily digest)
        </label>
      </div>
      {showAssignment && (
        <div className={cn(panelClass, "space-y-2")}>
          <div className={labelClass}>New leads</div>
          <Select value={s.assignmentMode} onValueChange={(v) => save({ assignmentMode: v as CrmSettings["assignmentMode"] })}>
            <SelectTrigger className="h-8 w-[260px] bg-card text-xs" size="sm" aria-label="Assignment mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="manual">I assign them myself</SelectItem>
              <SelectItem value="round_robin">Share them among agents in turn</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <p className="text-[11px] text-brand-muted-foreground">
        Changes save automatically.
      </p>
    </div>
  )
}
