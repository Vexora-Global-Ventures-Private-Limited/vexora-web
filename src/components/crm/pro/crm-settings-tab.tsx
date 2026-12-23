"use client"

import { useState } from "react"
import { Columns3, ListChecks, MessageSquareText, Settings2, Tag, Users, Zap } from "lucide-react"
import type { Tier } from "@/lib/nav-store"
import { cn } from "@/lib/utils"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import type { CrmFeature } from "@/lib/crm/live-features"
import { ComingSoon } from "@/components/crm/pro/shared"
import { PipelineEditor, TagsEditor } from "@/components/crm/pro/settings-pipeline-tags"
import { FieldsEditor, GeneralSettings, TeamPanel, TemplatesEditor } from "@/components/crm/pro/settings-fields-team"
import { RulesEditor } from "@/components/crm/pro/settings-rules"
import { AccountSwitcher, useIsActingAgent } from "@/components/crm/pro/account-switcher"

type Section = { id: string; label: string; icon: typeof Tag; feature: CrmFeature; kanbanOnly?: boolean }
const SECTIONS: Section[] = [
  { id: "pipeline", label: "Pipeline stages", icon: Columns3, feature: "customStages", kanbanOnly: true },
  { id: "fields", label: "Custom fields", icon: ListChecks, feature: "customFields" },
  { id: "tags", label: "Tags", icon: Tag, feature: "tags" },
  { id: "replies", label: "Quick replies", icon: MessageSquareText, feature: "replyTemplates" },
  { id: "rules", label: "Automation", icon: Zap, feature: "rules" },
  { id: "team", label: "Team", icon: Users, feature: "team", kanbanOnly: true },
  { id: "general", label: "Reminders & settings", icon: Settings2, feature: "leadProps" },
]

/** Tier limits — CRM spec §10 (the backend reads them from G8 config). */
const LIMITS = { M: { fields: 5, rules: 3, team: 0 }, J: { fields: 20, rules: 10, team: 5 }, V: { fields: 20, rules: 25, team: 25 } }

/** "Customize CRM": stages, fields, tags, quick replies, automation, team, settings. */
export function CrmSettingsTab({ tier }: { tier: Tier }) {
  const kanban = tier === "J" || tier === "V"
  const sections = SECTIONS.filter((s) => kanban || !s.kanbanOnly)
  const [active, setActive] = useState(sections[0].id)
  const section = sections.find((s) => s.id === active) ?? sections[0]
  const usable = useCrmFeature(section.feature)
  const limits = LIMITS[tier === "F" ? "M" : tier]
  const actingAgent = useIsActingAgent()
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif text-2xl font-bold text-brand-secondary">Customize CRM</h2>
        <p className="text-sm text-brand-muted-foreground">Shape the lead pipeline around how you sell.</p>
      </div>
      <AccountSwitcher />
      {actingAgent && (
        <p className="border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          You&apos;re an agent in this CRM — only the owner or a manager can change these settings.
        </p>
      )}
      <div className="flex gap-1 overflow-x-auto border-b border-brand-border" role="tablist" aria-label="CRM settings sections">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={active === s.id}
            onClick={() => setActive(s.id)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold",
              active === s.id ? "border-brand-primary text-brand-secondary" : "border-transparent text-brand-secondary/55 hover:text-brand-secondary",
            )}
          >
            <s.icon className="h-3.5 w-3.5" /> {s.label}
          </button>
        ))}
      </div>
      {actingAgent ? null : !usable ? (
        <ComingSoon feature={section.feature} title={section.label} />
      ) : section.id === "pipeline" ? (
        <PipelineEditor />
      ) : section.id === "fields" ? (
        <FieldsEditor max={limits.fields} />
      ) : section.id === "tags" ? (
        <TagsEditor />
      ) : section.id === "replies" ? (
        <TemplatesEditor />
      ) : section.id === "rules" ? (
        <RulesEditor tier={tier} max={limits.rules} />
      ) : section.id === "team" ? (
        <TeamPanel max={limits.team} />
      ) : (
        <GeneralSettings showAssignment={kanban} />
      )}
    </div>
  )
}
