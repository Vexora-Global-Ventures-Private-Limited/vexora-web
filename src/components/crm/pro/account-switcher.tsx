"use client"

import { useDispatch } from "react-redux"
import { Building } from "lucide-react"
import { toast } from "sonner"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useCrmAccount } from "@/lib/crm/account-store"
import { baseApi } from "@/store/api/baseApi"
import { useGetCrmAccountsQuery, useLeaveTeamMutation } from "@/store/api/crmApi"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/**
 * "Working in: my CRM / <seller>'s CRM" (CRM spec §17). Only shown when the
 * user belongs to at least one team. Switching sets the X-CRM-Account header
 * for every /crm/* call and reloads the CRM data.
 */
export function AccountSwitcher() {
  const can = useCrmFeature("team")
  const dispatch = useDispatch()
  const { data: accounts = [] } = useGetCrmAccountsQuery(undefined, { skip: !can })
  const accountId = useCrmAccount((s) => s.accountId)
  const role = useCrmAccount((s) => s.role)
  const set = useCrmAccount((s) => s.set)
  const [leave, { isLoading: leaving }] = useLeaveTeamMutation()
  if (!can || accounts.length < 2) return null
  const current = accountId ?? "me"
  const choose = (id: string) => {
    const a = accounts.find((x) => x.sellerAccountId === id)
    set(id === "me" || !a ? { accountId: null, role: "owner", name: null } : { accountId: a.sellerAccountId, role: a.role, name: a.sellerName })
    dispatch(baseApi.util.invalidateTags(["CrmLeads", "CrmTasks", "CrmTags", "CrmStages", "CrmFields", "CrmViews", "CrmTemplates", "CrmRules", "CrmTeam", "CrmSettings", "CrmAnalytics"]))
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Building className="h-4 w-4 text-brand-primary-dark" />
      <span className="text-brand-secondary/70">Working in</span>
      <Select value={current} onValueChange={choose}>
        <SelectTrigger className="h-8 w-[240px] bg-card text-xs" size="sm" aria-label="Which CRM you're working in">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((a) => (
            <SelectItem key={a.sellerAccountId} value={a.sellerAccountId}>
              {a.sellerName}
              {a.role !== "owner" ? ` · ${a.role}` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {accountId && (
        <>
          <span className="text-brand-secondary/55">{role === "agent" ? "You see only leads assigned to you." : "You can see and assign every lead."}</span>
          <button
            type="button"
            disabled={leaving}
            className="font-semibold text-red-600 hover:underline"
            onClick={async () => {
              try {
                await leave().unwrap()
                choose("me")
                toast.success("You left the team")
              } catch {
                toast.error("Couldn't leave the team.")
              }
            }}
          >
            Leave team
          </button>
        </>
      )}
    </div>
  )
}

/** True when the user is acting as an agent in someone else's CRM. */
export function useIsActingAgent() {
  const accountId = useCrmAccount((s) => s.accountId)
  const role = useCrmAccount((s) => s.role)
  return !!accountId && role === "agent"
}
