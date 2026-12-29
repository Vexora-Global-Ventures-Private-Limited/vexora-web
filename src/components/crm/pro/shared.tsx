"use client"

import { useState, type ReactNode } from "react"
import { useDispatch } from "react-redux"
import { FlaskConical, Hourglass, RotateCcw, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { baseApi } from "@/store/api/baseApi"
import { CRM_DEMO_ALLOWED, useCrmDemo } from "@/lib/crm/demo-mode"
import { CRM_SPEC_REF, type CrmFeature } from "@/lib/crm/live-features"
import { resetCrmMock, simulateIncomingLead } from "@/lib/crm/mock/router"
import { TAG_CLASS } from "@/components/crm/crm-lead"
import type { CrmField, CrmTag, CustomFieldValue } from "@/lib/crm/types"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export const labelClass = "text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground"
export const panelClass = "border border-brand-border bg-card p-4"
export const smallBtn =
  "inline-flex items-center gap-1.5 border border-brand-border bg-card px-3 py-1.5 text-xs font-semibold text-brand-secondary hover:border-brand-primary/50 disabled:opacity-50"
export const goldBtn = "btn-gold relative overflow-hidden px-4 py-1.5 text-xs font-bold disabled:opacity-50"

/**
 * Dev-only bar: turn CRM demo mode on/off, preview as another tier, reset
 * the sample data or simulate a buyer enquiry. Never rendered in a
 * production build.
 */
export function CrmDemoBar() {
  const dispatch = useDispatch()
  const enabled = useCrmDemo((s) => s.enabled)
  const tier = useCrmDemo((s) => s.tierOverride)
  const setEnabled = useCrmDemo((s) => s.setEnabled)
  const setTier = useCrmDemo((s) => s.setTierOverride)
  if (!CRM_DEMO_ALLOWED) return null

  const refresh = () => dispatch(baseApi.util.resetApiState())

  return (
    <div className="flex flex-wrap items-center gap-3 border border-dashed border-violet-300 bg-violet-50/70 px-3 py-2 text-xs text-violet-900 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-200">
      <FlaskConical className="h-4 w-4 shrink-0" />
      <label className="flex items-center gap-2 font-semibold">
        <Switch
          checked={enabled}
          onCheckedChange={(v) => {
            setEnabled(v)
            refresh()
          }}
          aria-label="CRM demo mode"
        />
        CRM demo mode
      </label>
      <span className="text-violet-800/70 dark:text-violet-300/70">
        {enabled ? "Sample data in this browser only — nothing is sent to the real backend." : "Off — showing your real data. Unbuilt features say “Coming soon”."}
      </span>
      {enabled && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select
            value={tier ?? "real"}
            onValueChange={(v) => {
              setTier(v === "real" ? null : (v as "M" | "J" | "V"))
              refresh()
            }}
          >
            <SelectTrigger className="h-7 w-[150px] bg-card text-[11px]" size="sm" aria-label="View the CRM as">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="real">View as: my tier</SelectItem>
              <SelectItem value="M">View as: Mercury</SelectItem>
              <SelectItem value="J">View as: Jupiter</SelectItem>
              <SelectItem value="V">View as: Venus</SelectItem>
            </SelectContent>
          </Select>
          <button
            type="button"
            className="inline-flex items-center gap-1 border border-violet-300 bg-white px-2 py-1 font-semibold hover:bg-violet-100 dark:border-violet-700 dark:bg-transparent"
            onClick={() => {
              const lead = simulateIncomingLead()
              refresh()
              toast.success(`New ${lead.channel.replace("_", " ")} lead from ${lead.buyer?.name}`)
            }}
          >
            <UserPlus className="h-3.5 w-3.5" /> Simulate new lead
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 border border-violet-300 bg-white px-2 py-1 font-semibold hover:bg-violet-100 dark:border-violet-700 dark:bg-transparent"
            onClick={() => {
              resetCrmMock()
              refresh()
              toast.success("Demo data reset")
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      )}
    </div>
  )
}

/** Shown where a feature's backend isn't live yet (and demo mode is off). */
export function ComingSoon({ feature, title, compact }: { feature: CrmFeature; title: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-start gap-2 border border-dashed border-brand-border bg-brand-tertiary/30 text-xs text-brand-secondary/65", compact ? "p-2.5" : "p-5")}>
      <Hourglass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-primary-dark" />
      <div>
        <b className="text-brand-secondary">{title}</b> — coming soon. It's built and waiting for the backend (CRM spec {CRM_SPEC_REF[feature]}).
        {CRM_DEMO_ALLOWED && " Turn on CRM demo mode to try it."}
      </div>
    </div>
  )
}

export function TagChip({ tag, onRemove, className }: { tag: Pick<CrmTag, "name" | "color">; onRemove?: () => void; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-semibold", TAG_CLASS[tag.color], className)}>
      {tag.name}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove tag ${tag.name}`} className="opacity-60 hover:opacity-100">
          ×
        </button>
      )}
    </span>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className={labelClass}>{children}</div>
      {action}
    </div>
  )
}

/** Datetime-local input value (local time) ⇄ ISO. */
export const toLocalInput = (iso: string | null) => {
  if (!iso) return ""
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null)

/** One input for a custom field value, by field type (spec D1). */
export function CustomFieldInput({
  field,
  value,
  onCommit,
  disabled,
}: {
  field: CrmField
  value: CustomFieldValue | undefined
  onCommit: (v: CustomFieldValue) => void
  disabled?: boolean
}) {
  const [draft, setDraft] = useState<string>(value == null ? "" : Array.isArray(value) ? value.join(", ") : String(value))
  const inputCls = "h-8 bg-card text-xs"
  switch (field.type) {
    case "boolean":
      return (
        <Select value={value === true ? "yes" : value === false ? "no" : "unset"} onValueChange={(v) => onCommit(v === "unset" ? null : v === "yes")} disabled={disabled}>
          <SelectTrigger className="h-8 bg-card text-xs" size="sm" aria-label={field.label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unset">—</SelectItem>
            <SelectItem value="yes">Yes</SelectItem>
            <SelectItem value="no">No</SelectItem>
          </SelectContent>
        </Select>
      )
    case "select":
      return (
        <Select value={typeof value === "string" ? value : "unset"} onValueChange={(v) => onCommit(v === "unset" ? null : v)} disabled={disabled}>
          <SelectTrigger className="h-8 bg-card text-xs" size="sm" aria-label={field.label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unset">—</SelectItem>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    case "multiselect": {
      const current = Array.isArray(value) ? value : []
      return (
        <div className="flex flex-wrap gap-1">
          {(field.options ?? []).map((o) => {
            const on = current.includes(o)
            return (
              <button
                key={o}
                type="button"
                disabled={disabled}
                onClick={() => onCommit(on ? current.filter((x) => x !== o) : [...current, o])}
                className={cn("border px-2 py-0.5 text-[11px]", on ? "border-brand-primary bg-brand-primary/10 font-semibold" : "border-brand-border")}
              >
                {o}
              </button>
            )
          })}
        </div>
      )
    }
    default:
      return (
        <Input
          type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
          value={field.type === "date" && draft ? draft.slice(0, 10) : draft}
          disabled={disabled}
          maxLength={200}
          aria-label={field.label}
          className={inputCls}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const v = draft.trim()
            if (!v) return onCommit(null)
            if (field.type === "number") {
              const n = Number(v)
              if (Number.isFinite(n)) onCommit(n)
              return
            }
            onCommit(field.type === "date" ? new Date(v).toISOString() : v)
          }}
        />
      )
  }
}

/** Display a custom field value as text. */
export function formatFieldValue(field: CrmField, v: CustomFieldValue | undefined): string {
  if (v == null || v === "") return "—"
  if (field.type === "boolean") return v ? "Yes" : "No"
  if (field.type === "date") return new Date(String(v)).toLocaleDateString("en-IN", { dateStyle: "medium" })
  if (field.type === "number" && /budget|price|₹/i.test(field.label)) return `₹${Number(v).toLocaleString("en-IN")}`
  return Array.isArray(v) ? v.join(", ") : String(v)
}
