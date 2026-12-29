"use client"

import { useState } from "react"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getApiErrorDetails, getApiErrorMessage } from "@/lib/api-error"
import { TAG_COLORS, type StageType, type TagColor } from "@/lib/crm/types"
import {
  useCreateStageMutation,
  useCreateTagMutation,
  useDeleteStageMutation,
  useDeleteTagMutation,
  useGetStagesFullQuery,
  useGetTagsQuery,
  useReorderStagesMutation,
  useUpdateStageMutation,
  useUpdateTagMutation,
} from "@/store/api/crmApi"
import { TAG_CLASS } from "@/components/crm/crm-lead"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TagChip, goldBtn, panelClass, smallBtn } from "@/components/crm/pro/shared"

const STAGE_TYPE_LABEL: Record<StageType, string> = { open: "In progress", won: "Won", lost: "Lost" }

const errText = (err: unknown, fallback: string) => {
  const reason = getApiErrorDetails(err)?.reason
  if (reason === "NEED_OPEN_WON_LOST") return "Keep at least one In progress, one Won and one Lost stage."
  if (reason === "MIN_STAGES") return "A board needs at least 3 stages."
  if (reason === "MOVE_TO_REQUIRED") return "Choose where this stage's leads should go."
  return getApiErrorMessage(err) ?? fallback
}

export function ColorPicker({ value, onChange }: { value: TagColor; onChange: (c: TagColor) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Colour">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn("h-5 w-5 border", TAG_CLASS[c], value === c && "ring-2 ring-brand-primary ring-offset-1")}
        />
      ))}
    </div>
  )
}

/** Custom pipeline stages (CRM spec C7). Jupiter and Venus only. */
export function PipelineEditor() {
  const { data: stages = [], isLoading, isError, refetch } = useGetStagesFullQuery()
  const [createStage, { isLoading: creating }] = useCreateStageMutation()
  const [updateStage] = useUpdateStageMutation()
  const [reorder] = useReorderStagesMutation()
  const [deleteStage] = useDeleteStageMutation()
  const [name, setName] = useState("")
  const [color, setColor] = useState<TagColor>("blue")
  const [type, setType] = useState<StageType>("open")
  const [deleting, setDeleting] = useState<{ id: string; moveTo: string } | null>(null)

  const move = async (index: number, dir: -1 | 1) => {
    const ids = stages.map((s) => s._id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    await reorder(ids).unwrap().catch((err) => toast.error(errText(err, "Couldn't reorder.")))
  }

  if (isLoading) return <p className="text-sm text-brand-muted-foreground">Loading your stages…</p>
  if (isError)
    return (
      <p className="text-sm text-red-500">
        Couldn&apos;t load your stages. <button onClick={() => refetch()} className="underline">Retry</button>
      </p>
    )

  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">
        Rename, recolour, reorder, add or remove the columns of your Kanban board. Keep at least one <b>In progress</b>, one <b>Won</b> and one <b>Lost</b> stage. Up to 12 stages.
      </p>
      <ul className="space-y-2">
        {stages.map((s, i) => (
          <li key={s._id} className={cn(panelClass, "flex flex-wrap items-center gap-3 p-3")}>
            <div className="flex flex-col">
              <button type="button" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-20">
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label={`Move ${s.name} down`} disabled={i === stages.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-20">
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
            <Input
              defaultValue={s.name}
              maxLength={24}
              aria-label={`Name of stage ${i + 1}`}
              className="h-8 w-40 bg-card text-sm"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== s.name) updateStage({ id: s._id, body: { name: v } }).unwrap().catch((err) => toast.error(errText(err, "Couldn't rename.")))
              }}
            />
            <ColorPicker value={s.color} onChange={(c) => updateStage({ id: s._id, body: { color: c } })} />
            <Select value={s.type} onValueChange={(v) => updateStage({ id: s._id, body: { type: v as StageType } }).unwrap().catch((err) => toast.error(errText(err, "Couldn't change the type.")))}>
              <SelectTrigger className="h-8 w-[130px] bg-card text-xs" size="sm" aria-label={`Type of ${s.name}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(STAGE_TYPE_LABEL) as StageType[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {STAGE_TYPE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-brand-muted-foreground">{s.leadCount ?? 0} leads</span>
            <div className="ml-auto">
              {deleting?.id === s._id ? (
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  {(s.leadCount ?? 0) > 0 && (
                    <Select value={deleting.moveTo} onValueChange={(v) => setDeleting({ id: s._id, moveTo: v })}>
                      <SelectTrigger className="h-8 w-[150px] bg-card text-xs" size="sm" aria-label="Move its leads to">
                        <SelectValue placeholder="Move leads to…" />
                      </SelectTrigger>
                      <SelectContent>
                        {stages
                          .filter((x) => x._id !== s._id)
                          .map((x) => (
                            <SelectItem key={x._id} value={x._id}>
                              {x.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                  <button
                    type="button"
                    className={cn(smallBtn, "border-red-300 text-red-600")}
                    disabled={(s.leadCount ?? 0) > 0 && !deleting.moveTo}
                    onClick={async () => {
                      try {
                        const res = await deleteStage({ id: s._id, moveTo: deleting.moveTo || undefined }).unwrap()
                        toast.success(`Stage removed${res.moved ? ` — ${res.moved} leads moved` : ""}`)
                        setDeleting(null)
                      } catch (err) {
                        toast.error(errText(err, "Couldn't remove the stage."))
                      }
                    }}
                  >
                    Confirm remove
                  </button>
                  <button type="button" className="text-brand-secondary/50" onClick={() => setDeleting(null)}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" aria-label={`Remove stage ${s.name}`} onClick={() => setDeleting({ id: s._id, moveTo: "" })} className="text-brand-secondary/40 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className={cn(panelClass, "flex flex-wrap items-center gap-3")}>
        <Input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="New stage, e.g. Token paid" className="h-8 w-48 bg-card text-sm" aria-label="New stage name" />
        <ColorPicker value={color} onChange={setColor} />
        <Select value={type} onValueChange={(v) => setType(v as StageType)}>
          <SelectTrigger className="h-8 w-[130px] bg-card text-xs" size="sm" aria-label="New stage type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(STAGE_TYPE_LABEL) as StageType[]).map((t) => (
              <SelectItem key={t} value={t}>
                {STAGE_TYPE_LABEL[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <button
          type="button"
          className={goldBtn}
          disabled={creating || !name.trim()}
          onClick={async () => {
            try {
              await createStage({ name: name.trim(), color, type }).unwrap()
              setName("")
              toast.success("Stage added")
            } catch (err) {
              toast.error(errText(err, "Couldn't add the stage."))
            }
          }}
        >
          <span className="relative z-10 flex items-center gap-1">
            <Plus className="h-3.5 w-3.5" /> Add stage
          </span>
        </button>
      </div>
    </div>
  )
}

/** Account tags (CRM spec C4). */
export function TagsEditor() {
  const { data: tags = [], isLoading } = useGetTagsQuery()
  const [createTag, { isLoading: creating }] = useCreateTagMutation()
  const [updateTag] = useUpdateTagMutation()
  const [deleteTag] = useDeleteTagMutation()
  const [name, setName] = useState("")
  const [color, setColor] = useState<TagColor>("red")
  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-secondary/70">Tags group leads your way — “Hot”, “NRI”, “Investor”. Up to 30 tags, 10 per lead.</p>
      {isLoading && <p className="text-sm text-brand-muted-foreground">Loading tags…</p>}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {tags.map((t) => (
          <li key={t._id} className={cn(panelClass, "flex flex-wrap items-center gap-3 p-3")}>
            <TagChip tag={t} />
            <Input
              defaultValue={t.name}
              maxLength={24}
              aria-label={`Rename tag ${t.name}`}
              className="h-8 w-32 bg-card text-xs"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== t.name) updateTag({ id: t._id, body: { name: v } }).unwrap().catch((err) => toast.error(getApiErrorMessage(err) ?? "Couldn't rename."))
              }}
            />
            <ColorPicker value={t.color} onChange={(c) => updateTag({ id: t._id, body: { color: c } })} />
            <span className="text-[11px] text-brand-muted-foreground">{t.leadCount ?? 0} leads</span>
            <button type="button" aria-label={`Delete tag ${t.name}`} onClick={() => deleteTag(t._id)} className="ml-auto text-brand-secondary/40 hover:text-red-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className={cn(panelClass, "flex flex-wrap items-center gap-3")}>
        <Input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="New tag" className="h-8 w-40 bg-card text-sm" aria-label="New tag name" />
        <ColorPicker value={color} onChange={setColor} />
        <button
          type="button"
          className={goldBtn}
          disabled={creating || !name.trim()}
          onClick={async () => {
            try {
              await createTag({ name: name.trim(), color }).unwrap()
              setName("")
            } catch (err) {
              toast.error(getApiErrorMessage(err) ?? "Couldn't add the tag.")
            }
          }}
        >
          <span className="relative z-10">Add tag</span>
        </button>
      </div>
    </div>
  )
}
