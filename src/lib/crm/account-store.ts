"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { TeamRole } from "@/lib/crm/types"

/**
 * Which seller's CRM the user is working in (CRM spec §17). `null` = their
 * own. Sent as the `X-CRM-Account` header on every /crm/* request.
 */
type AccountState = {
  accountId: string | null
  role: TeamRole
  name: string | null
  set: (a: { accountId: string | null; role: TeamRole; name: string | null }) => void
}

export const useCrmAccount = create<AccountState>()(
  persist(
    (set) => ({
      accountId: null,
      role: "owner",
      name: null,
      set: (a) => set(a),
    }),
    { name: "vxp-crm-account" },
  ),
)

export const crmAccountHeader = () => useCrmAccount.getState().accountId
export const crmActingRole = () => useCrmAccount.getState().role
