"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlarmClock, Bookmark, CheckSquare, Download, ListTodo, Settings2, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/lib/routes"
import { getApiErrorMessage } from "@/lib/api-error"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import type { BulkAction, CrmLeadQuery, CrmSort, Priority } from "@/lib/crm/types"
import type { CrmLeadsParams, CrmStage, MercuryStatus } from "@/store/api/leadsApi"
import {
  useBulkLeadsMutation,
  useCreateViewMutation,
  useDeleteViewMutation,
  useExportLeadsMutation,
  useGetCrmSummaryFullQuery,
  useGetTagsQuery,
  useGetTeamQuery,
  useGetViewsQuery,
  useGetMyProjectsQuery,
} from "@/store/api/crmApi"
import { MERCURY_STATUSES, MERCURY_STATUS_LABEL, PRIORITY_LABEL } from "@/components/crm/crm-lead"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { smallBtn } from "@/components/crm/pro/shared"

/** Phase 2/3 filter state for the pipeline (CRM spec C5 / D2). */
export type ProFilters = {
  q: string
  priority: Priority | "all"
  tagId: string
  followUp: NonNullable<CrmLeadsParams["followUp"]> | "all"
  assigneeId: string
  projectId: string
  sort: CrmSort
}
export const EMPTY_PRO: ProFilters = { q: "", priority: "all", tagId: "all", followUp: "all", assigneeId: "all", projectId: "all", sort: "newest" }

/** Only the params whose backend is usable right now are sent. */
export function proParams(f: ProFilters, can: { search: boolean; props: boolean; tags: boolean; team: boolean; projects?: boolean }): Partial<CrmLeadsParams> {
  return {
    ...(can.projects && f.projectId !== "all" ? { projectId: f.projectId } : {}),
    ...(can.search && f.q.trim().length >= 2 ? { q: f.q.trim() } : {}),
    ...(can.search && f.sort !== "newest" ? { sort: f.sort } : {}),
    ...(can.props && f.priority !== "all" ? { priority: f.priority } : {}),
    ...(can.props && f.followUp !== "all" ? { followUp: f.followUp } : {}),
    ...(can.tags && f.tagId !== "all" ? { tagIds: f.tagId } : {}),
    ...(can.team && f.assigneeId !== "all" ? { assigneeId: f.assigneeId } : {}),
  }
}

/** "Overdue 2 · Due today 3 · Open tasks 5" — click to filter. */
export function TodayStrip({ onFollowUp }: { onFollowUp: (f: ProFilters["followUp"]) => void }) {
  const can = useCrmFeature("summaryExtras")
  const router = useRouter()
  const { data } = useGetCrmSummaryFullQuery(undefined, { skip: !can })
  if (!can || !data?.followUps) return null
  const { overdue, today } = data.followUps
  const tasks = data.tasks
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <AlarmClock className="h-4 w-4 text-brand-primary-dark" />
      <button type="button" onClick={() => onFollowUp("overdue")} className={cn(smallBtn, overdue > 0 && "border-red-300 text-red-600")}>
        Overdue follow-ups · {overdue}
      </button>
      <button type="button" onClick={() => onFollowUp("today")} className={cn(smallBtn, today > 0 && "border-amber-300 text-amber-700")}>
        Due today · {today}
      </button>
      {tasks && (
        <button type="button" onClick={() => router.push(`${ROUTES.dashboard}?tab=tasks`)} className={smallBtn}>
          <ListTodo className="h-3.5 w-3.5" /> Open tasks · {tasks.open}
          {tasks.overdue > 0 && <span className="text-red-600">({tasks.overdue} overdue)</span>}
        </button>
      )}
    </div>
  )
}

/** Second filter row + sort, saved views, export and the Customize link. */
export function ProFilterBar({
  value,
  onChange,
  baseFilters,
  isKanbanTier,
  isVenus,
}: {
  value: ProFilters
  onChange: (f: ProFilters) => void
  baseFilters: CrmLeadsParams
  isKanbanTier: boolean
  isVenus?: boolean
}) {
  const canProjects = useCrmFeature("projectEnquiries")
  const { data: projects = [] } = useGetMyProjectsQuery(undefined, { skip: !canProjects || !isVenus })
  const router = useRouter()
  const canSearch = useCrmFeature("search")
  const canProps = useCrmFeature("leadProps")
  const canTags = useCrmFeature("tags")
  const canTeam = useCrmFeature("team")
  const canViews = useCrmFeature("views")
  const canExport = useCrmFeature("exportCsv")
  const { data: tags = [] } = useGetTagsQuery(undefined, { skip: !canTags })
  const { data: team } = useGetTeamQuery(undefined, { skip: !canTeam || !isKanbanTier })
  const { data: views = [] } = useGetViewsQuery(undefined, { skip: !canViews })
  const [createView, { isLoading: savingView }] = useCreateViewMutation()
  const [deleteView] = useDeleteViewMutation()
  const [exportLeads, { isLoading: exporting }] = useExportLeadsMutation()
  const [naming, setNaming] = useState<string | null>(null)
  const any = canSearch || canProps || canTags || canTeam || canViews || canExport || (canProjects && isVenus)
  if (!any) return null
  const set = (patch: Partial<ProFilters>) => onChange({ ...value, ...patch })
  const active = JSON.stringify(value) !== JSON.stringify({ ...EMPTY_PRO, q: value.q })

  const query: CrmLeadQuery = { ...baseFilters, ...proParams(value, { search: canSearch, props: canProps, tags: canTags, team: canTeam, projects: canProjects }) } as CrmLeadQuery

  const download = async () => {
    try {
      const csv = await exportLeads(query).unwrap()
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `vxp-leads-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(getApiErrorMessage(err) ?? "Couldn't export the leads.")
    }
  }

  return (
    <div className="space-y-2">
      {canViews && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Bookmark className="h-3.5 w-3.5 text-brand-primary-dark" />
          {views.map((v) => (
            <span key={v._id} className="inline-flex items-center border border-brand-border bg-card text-xs">
              <button
                type="button"
                className="px-2 py-1 font-semibold hover:text-brand-primary-dark"
                onClick={() =>
                  onChange({
                    ...EMPTY_PRO,
                    priority: (v.filters.priority as Priority) ?? "all",
                    tagId: v.filters.tagIds ?? "all",
                    followUp: v.filters.followUp ?? "all",
                    assigneeId: v.filters.assigneeId ?? "all",
                    q: v.filters.q ?? "",
                    sort: v.sort,
                  })
                }
              >
                {v.name}
                {v.shared && <span className="ml-1 text-[10px] font-normal text-brand-muted-foreground">shared</span>}
              </button>
              <button type="button" aria-label={`Delete view ${v.name}`} className="px-1 text-brand-secondary/40 hover:text-red-500" onClick={() => deleteView(v._id)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {naming === null ? (
            <button type="button" className="px-2 py-1 text-xs font-semibold text-brand-primary-dark hover:underline" onClick={() => setNaming("")}>
              + Save current view
            </button>
          ) : (
            <span className="flex items-center gap-1">
              <Input autoFocus value={naming} maxLength={40} onChange={(e) => setNaming(e.target.value)} placeholder="View name" className="h-7 w-36 bg-card text-xs" aria-label="View name" />
              <button
                type="button"
                className={smallBtn}
                disabled={savingView || !naming.trim()}
                onClick={async () => {
                  try {
                    const { sort, ...filters } = query
                    await createView({ name: naming.trim(), filters, sort: sort ?? value.sort }).unwrap()
                    setNaming(null)
                    toast.success("View saved")
                  } catch (err) {
                    toast.error(getApiErrorMessage(err) ?? "Couldn't save the view.")
                  }
                }}
              >
                Save
              </button>
              <button type="button" className="text-xs text-brand-secondary/50" onClick={() => setNaming(null)}>
                Cancel
              </button>
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border border-brand-border bg-card p-3">
        {canProps && (
          <>
            <Select value={value.followUp} onValueChange={(v) => set({ followUp: v as ProFilters["followUp"] })}>
              <SelectTrigger className="h-9 w-[150px] bg-card text-xs" size="sm" aria-label="Filter by follow-up">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any follow-up</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="today">Due today</SelectItem>
                <SelectItem value="upcoming">Upcoming</SelectItem>
                <SelectItem value="none">No follow-up</SelectItem>
              </SelectContent>
            </Select>
            <Select value={value.priority} onValueChange={(v) => set({ priority: v as ProFilters["priority"] })}>
              <SelectTrigger className="h-9 w-[130px] bg-card text-xs" size="sm" aria-label="Filter by priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any priority</SelectItem>
                {(["high", "medium", "low"] as Priority[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
        {canTags && tags.length > 0 && (
          <Select value={value.tagId} onValueChange={(v) => set({ tagId: v })}>
            <SelectTrigger className="h-9 w-[130px] bg-card text-xs" size="sm" aria-label="Filter by tag">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any tag</SelectItem>
              {tags.map((t) => (
                <SelectItem key={t._id} value={t._id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canTeam && isKanbanTier && team && (
          <Select value={value.assigneeId} onValueChange={(v) => set({ assigneeId: v })}>
            <SelectTrigger className="h-9 w-[150px] bg-card text-xs" size="sm" aria-label="Filter by assignee">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Anyone</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {team.members.map((m) => (
                <SelectItem key={m._id} value={m._id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canProjects && isVenus && projects.length > 0 && (
          <Select value={value.projectId} onValueChange={(v) => set({ projectId: v })}>
            <SelectTrigger className="h-9 w-[170px] bg-card text-xs" size="sm" aria-label="Filter by project">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p._id} value={p._id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canSearch && (
          <Select value={value.sort} onValueChange={(v) => set({ sort: v as CrmSort })}>
            <SelectTrigger className="h-9 w-[160px] bg-card text-xs" size="sm" aria-label="Sort leads">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="follow_up">Follow-up soonest</SelectItem>
              <SelectItem value="priority">Highest priority</SelectItem>
              <SelectItem value="last_activity">Recently active</SelectItem>
            </SelectContent>
          </Select>
        )}
        {active && (
          <button type="button" onClick={() => onChange({ ...EMPTY_PRO, q: value.q })} className="flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-brand-secondary/55 hover:text-brand-secondary">
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {canExport && (
            <button type="button" onClick={download} disabled={exporting} className={smallBtn}>
              <Download className="h-3.5 w-3.5" /> {exporting ? "Exporting…" : "Export CSV"}
            </button>
          )}
          <button type="button" onClick={() => router.push(`${ROUTES.dashboard}?tab=crm-settings`)} className={smallBtn}>
            <Settings2 className="h-3.5 w-3.5" /> Customize CRM
          </button>
        </div>
      </div>
    </div>
  )
}

/** Bulk bar for selected rows (CRM spec D7). */
export function BulkBar({
  selected,
  onDone,
  onClear,
  isKanbanTier,
  stages,
}: {
  selected: string[]
  onDone: () => void
  onClear: () => void
  isKanbanTier: boolean
  stages: CrmStage[]
}) {
  const canTags = useCrmFeature("tags")
  const canTeam = useCrmFeature("team")
  const { data: tags = [] } = useGetTagsQuery(undefined, { skip: !canTags })
  const { data: team } = useGetTeamQuery(undefined, { skip: !canTeam || !isKanbanTier })
  const [bulk, { isLoading }] = useBulkLeadsMutation()
  if (selected.length === 0) return null
  const run = async (action: BulkAction, value: unknown, label: string) => {
    try {
      const res = await bulk({ leadIds: selected, action, value }).unwrap()
      toast.success(`${label}: ${res.updated} updated${res.skipped.length ? `, ${res.skipped.length} skipped (locked or not allowed)` : ""}`)
      onDone()
    } catch (err) {
      toast.error(getApiErrorMessage(err) ?? "Bulk update failed.")
    }
  }
  const trigger = "h-8 w-[150px] bg-card text-xs"
  return (
    <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 border border-brand-primary/50 bg-brand-tertiary p-2.5 text-xs shadow-md">
      <CheckSquare className="h-4 w-4 text-brand-primary-dark" />
      <b>{selected.length} selected</b>
      {isKanbanTier ? (
        <Select value="" onValueChange={(v) => run("move_stage", v, "Moved")} disabled={isLoading}>
          <SelectTrigger className={trigger} size="sm" aria-label="Move selected to stage">
            <SelectValue placeholder="Move to stage…" />
          </SelectTrigger>
          <SelectContent>
            {stages.map((s) => (
              <SelectItem key={s._id} value={s._id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Select value="" onValueChange={(v) => run("set_status", v as MercuryStatus, "Status set")} disabled={isLoading}>
          <SelectTrigger className={trigger} size="sm" aria-label="Set status of selected">
            <SelectValue placeholder="Set status…" />
          </SelectTrigger>
          <SelectContent>
            {MERCURY_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {MERCURY_STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Select value="" onValueChange={(v) => run("set_priority", v === "none" ? null : v, "Priority set")} disabled={isLoading}>
        <SelectTrigger className={trigger} size="sm" aria-label="Set priority of selected">
          <SelectValue placeholder="Set priority…" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No priority</SelectItem>
          {(["high", "medium", "low"] as Priority[]).map((p) => (
            <SelectItem key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {canTags && tags.length > 0 && (
        <Select value="" onValueChange={(v) => run("add_tags", [v], "Tagged")} disabled={isLoading}>
          <SelectTrigger className={trigger} size="sm" aria-label="Tag selected">
            <SelectValue placeholder="Add tag…" />
          </SelectTrigger>
          <SelectContent>
            {tags.map((t) => (
              <SelectItem key={t._id} value={t._id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {canTeam && isKanbanTier && team && (
        <Select value="" onValueChange={(v) => run("assign", v === "none" ? null : v, "Assigned")} disabled={isLoading}>
          <SelectTrigger className={trigger} size="sm" aria-label="Assign selected">
            <SelectValue placeholder="Assign to…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Unassigned</SelectItem>
            {team.members.map((m) => (
              <SelectItem key={m._id} value={m._id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <button
        type="button"
        className={smallBtn}
        disabled={isLoading}
        onClick={() => {
          const d = new Date(Date.now() + 86_400_000)
          d.setHours(10, 0, 0, 0)
          void run("set_follow_up", d.toISOString(), "Follow-up set for tomorrow 10 am")
        }}
      >
        Follow up tomorrow
      </button>
      <button type="button" className="ml-auto text-xs font-semibold text-brand-secondary/60 hover:text-brand-secondary" onClick={onClear}>
        Clear selection
      </button>
    </div>
  )
}
