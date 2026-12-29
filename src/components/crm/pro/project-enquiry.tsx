"use client"

import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { CalendarCheck, MessageSquare, PhoneCall, Send } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/lib/routes"
import { useNav } from "@/lib/nav-store"
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useCreateLeadMutation, type LeadChannel } from "@/store/api/leadsApi"
import { leadSourceFields } from "@/lib/crm/ad-attribution"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ComingSoon, fromLocalInput, goldBtn, toLocalInput } from "@/components/crm/pro/shared"

const CHANNELS: { id: LeadChannel; label: string; icon: typeof Send }[] = [
  { id: "whatsapp", label: "WhatsApp", icon: Send },
  { id: "callback", label: "Request a callback", icon: PhoneCall },
  { id: "site_visit", label: "Book a site visit", icon: CalendarCheck },
  { id: "enquiry_form", label: "Send an enquiry", icon: MessageSquare },
]

/** Enquire about a Venus project (CRM spec C8) — POST /leads with projectId. */
export function ProjectEnquiry({
  projectId,
  projectName,
  isOwner,
  units = [],
}: {
  projectId: string
  projectName: string
  isOwner: boolean
  /** Available units — the buyer may pick one (optional, spec C8 `unitId`). */
  units?: { _id: string; label: string }[]
}) {
  const can = useCrmFeature("projectEnquiries")
  const { user } = useNav()
  const router = useRouter()
  const pathname = usePathname()
  const [createLead, { isLoading }] = useCreateLeadMutation()
  const [channel, setChannel] = useState<LeadChannel>("site_visit")
  const [when, setWhen] = useState("")
  const [message, setMessage] = useState("")
  const [sent, setSent] = useState(false)
  const [unitId, setUnitId] = useState("any")
  if (isOwner) return null
  if (!can) return <ComingSoon feature="projectEnquiries" title="Enquire about this project" />

  const needsTime = channel === "callback" || channel === "site_visit"
  const submit = async () => {
    if (!user?.id) return router.push(ROUTES.loginWithReturn(pathname))
    // Open the WhatsApp tab inside the click so pop-up blockers allow it.
    const tab = channel === "whatsapp" ? window.open("about:blank", "_blank") : null
    try {
      const res = await createLead({
        projectId,
        ...(unitId !== "any" ? { unitId } : {}),
        channel,
        ...leadSourceFields("project_page"),
        ...(needsTime && when ? { preferredTime: fromLocalInput(when)! } : {}),
        ...(channel === "enquiry_form" || channel === "callback" ? (message.trim() ? { message: message.trim() } : {}) : {}),
      }).unwrap()
      if (res.whatsappUrl && tab) tab.location.href = res.whatsappUrl
      else tab?.close()
      setSent(true)
    } catch (err) {
      tab?.close()
      const code = getApiErrorCode(err)
      if (code === "MOBILE_NOT_VERIFIED" || code === "PROFILE_INCOMPLETE") return router.push(`${ROUTES.dashboard}?tab=settings`)
      toast.error(code === "QUOTA_EXHAUSTED" ? "You've used your free contacts — upgrade to keep enquiring." : getApiErrorMessage(err) ?? "Couldn't send your enquiry.")
    }
  }

  if (sent)
    return (
      <div className="border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
        <b>Sent to the developer.</b> You&apos;ll find it under Dashboard → Enquiries.
      </div>
    )

  return (
    <div className="space-y-3 border border-brand-border bg-card p-5">
      <h2 className="font-serif text-lg font-bold text-brand-secondary">Interested in {projectName}?</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How would you like to be contacted">
        {CHANNELS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={channel === c.id}
            onClick={() => setChannel(c.id)}
            className={cn("flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold", channel === c.id ? "border-brand-primary bg-brand-primary/10" : "border-brand-border")}
          >
            <c.icon className="h-3.5 w-3.5" /> {c.label}
          </button>
        ))}
      </div>
      {units.length > 0 && (
        <label className="block text-xs text-brand-secondary/70">
          Interested in a specific unit? (optional)
          <Select value={unitId} onValueChange={setUnitId}>
            <SelectTrigger className="mt-1 h-9 max-w-xs bg-card text-sm" aria-label="Unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any available unit</SelectItem>
              {units.map((u) => (
                <SelectItem key={u._id} value={u._id}>
                  {u.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      )}
      {needsTime && (
        <label className="block text-xs text-brand-secondary/70">
          Preferred time
          <Input
            type="datetime-local"
            value={when}
            min={toLocalInput(new Date().toISOString())}
            max={toLocalInput(new Date(Date.now() + 60 * 86_400_000).toISOString())}
            onChange={(e) => setWhen(e.target.value)}
            className="mt-1 h-9 max-w-xs bg-card text-sm"
          />
          <span className="mt-1 block text-[11px] text-brand-muted-foreground">Within the next 60 days.</span>
        </label>
      )}
      {(channel === "enquiry_form" || channel === "callback") && (
        <Textarea value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} placeholder="Which configuration interests you? Any questions?" className="min-h-20 bg-card text-sm" aria-label="Message" />
      )}
      <button type="button" onClick={submit} disabled={isLoading} className={goldBtn}>
        <span className="relative z-10">{!user?.id ? "Sign in to enquire" : isLoading ? "Sending…" : "Send to the developer"}</span>
      </button>
      <p className="text-[11px] text-brand-muted-foreground">Your number stays private — the developer contacts you through VXP.</p>
    </div>
  )
}
