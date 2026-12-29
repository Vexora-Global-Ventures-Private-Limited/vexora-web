"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, ListTodo } from "lucide-react"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/lib/routes"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useGetCrmLeadsFullQuery, useGetTasksQuery, useUpdateTaskMutation } from "@/store/api/crmApi"
import { followUpLabel } from "@/components/crm/crm-lead"
import { StatusPill } from "@/components/dashboard/status-pill"
import { ComingSoon, panelClass } from "@/components/crm/pro/shared"
import { AccountSwitcher } from "@/components/crm/pro/account-switcher"

type Due = "overdue" | "today" | "upcoming" | "none"
const DUE_LABEL: Record<Due, string> = { overdue: "Overdue", today: "Due today", upcoming: "Upcoming", none: "No due date" }

/** "My day": follow-ups and tasks due (CRM spec C2/C3). */
export function TasksTab() {
  const canTasks = useCrmFeature("tasks")
  const canProps = useCrmFeature("leadProps")
  const [due, setDue] = useState<Due>("overdue")
  const router = useRouter()
  const openLead = (id: string) => router.push(`${ROUTES.dashboard}?tab=leads&lead=${id}`)
  const { data: tasks, isLoading } = useGetTasksQuery({ status: "open", due, limit: 100 }, { skip: !canTasks })
  const { data: followUps } = useGetCrmLeadsFullQuery({ followUp: due === "none" ? "none" : due, sort: "follow_up", limit: 50, delivery: "delivered" }, { skip: !canProps || due === "none" })
  const [updateTask] = useUpdateTaskMutation()
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif text-2xl font-bold text-brand-secondary">Tasks & follow-ups</h2>
        <p className="text-sm text-brand-muted-foreground">Everything you promised a buyer, in one list.</p>
      </div>
      <AccountSwitcher />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DUE_LABEL) as Due[]).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDue(d)}
            className={cn("border px-3 py-1.5 text-xs font-semibold", due === d ? "border-brand-primary bg-brand-primary/10" : "border-brand-border")}
          >
            {DUE_LABEL[d]}
          </button>
        ))}
      </div>

      {canProps ? (
        due !== "none" && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold">Follow-ups</h3>
            {(followUps?.leads ?? []).length === 0 && <p className="text-xs text-brand-muted-foreground">Nothing here.</p>}
            {(followUps?.leads ?? []).map((l) => {
              const f = followUpLabel(l.followUpAt)
              return (
                <button key={l._id} type="button" onClick={() => openLead(l._id)} className={cn(panelClass, "flex w-full flex-wrap items-center gap-3 p-3 text-left hover:border-brand-primary/50")}>
                  {f && <StatusPill tone={f.tone}>{f.text}</StatusPill>}
                  <b className="text-sm">{l.buyer?.name ?? "Buyer"}</b>
                  <span className="text-xs text-brand-secondary/60">{l.listing?.title ?? l.project?.name}</span>
                  {l.followUpNote && <span className="text-xs italic text-brand-secondary/70">“{l.followUpNote}”</span>}
                </button>
              )
            })}
          </section>
        )
      ) : (
        <ComingSoon feature="leadProps" title="Follow-ups" />
      )}

      {canTasks ? (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <ListTodo className="h-4 w-4" /> Tasks
          </h3>
          {isLoading && <p className="text-xs text-brand-muted-foreground">Loading…</p>}
          {!isLoading && (tasks?.tasks ?? []).length === 0 && <p className="text-xs text-brand-muted-foreground">No open tasks here.</p>}
          {(tasks?.tasks ?? []).map((t) => (
            <div key={t._id} className={cn(panelClass, "flex flex-wrap items-center gap-3 p-3")}>
              <button type="button" onClick={() => updateTask({ id: t._id, body: { done: true } })} aria-label={`Mark "${t.title}" done`} className="grid h-5 w-5 place-items-center border border-brand-border hover:border-emerald-500">
                <Check className="h-3 w-3 opacity-30" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{t.title}</div>
                <div className="text-[11px] text-brand-secondary/60">
                  {t.lead.buyerName ?? "Buyer"} · {t.lead.listingTitle}
                  {t.dueAt && ` · due ${new Date(t.dueAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`}
                </div>
              </div>
              <button type="button" className="text-xs font-semibold text-brand-primary-dark hover:underline" onClick={() => openLead(t.leadId)}>
                Open lead
              </button>
            </div>
          ))}
        </section>
      ) : (
        <ComingSoon feature="tasks" title="Tasks" />
      )}
    </div>
  )
}
