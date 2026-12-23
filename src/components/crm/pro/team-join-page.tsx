"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Users } from "lucide-react"
import { useNav } from "@/lib/nav-store"
import { ROUTES } from "@/lib/routes"
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useCrmAccount } from "@/lib/crm/account-store"
import { useAcceptInviteMutation, useGetInvitePreviewQuery } from "@/store/api/crmApi"
import { ComingSoon, goldBtn } from "@/components/crm/pro/shared"
import { useState } from "react"

/** /team/join?token=… — preview and accept a CRM team invite (spec §17). */
export function TeamJoinPage() {
  const can = useCrmFeature("team")
  const token = useSearchParams().get("token") ?? ""
  const { user } = useNav()
  const router = useRouter()
  const setAccount = useCrmAccount((s) => s.set)
  const { data, error, isLoading } = useGetInvitePreviewQuery(token, { skip: !can || !token })
  const [accept, { isLoading: accepting }] = useAcceptInviteMutation()
  const [err, setErr] = useState<string | null>(null)

  const body = () => {
    if (!can) return <ComingSoon feature="team" title="Team invites" />
    if (!token) return <p className="text-sm text-red-500">This link is missing its invite code. Ask for a new invite.</p>
    if (isLoading) return <p className="text-sm text-brand-muted-foreground">Checking your invite…</p>
    if (error)
      return (
        <p className="text-sm text-red-500">
          {getApiErrorCode(error) === "INVITE_EXPIRED" ? "This invite has expired or was cancelled. Ask for a new one." : "This invite link isn't valid."}
        </p>
      )
    if (!data) return null
    return (
      <div className="space-y-4">
        <p className="text-sm text-brand-secondary/80">
          <b>{data.sellerName}</b> invited you to work leads in their VXP CRM as {data.role === "manager" ? "a manager" : "an agent"}.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-brand-secondary/70">
          <li>You keep your own VXP account; this only adds access to their lead pipeline.</li>
          <li>{data.role === "agent" ? "You'll see only the leads assigned to you." : "You'll see every lead and can assign them."}</li>
          <li>Sign in with the same mobile number or email the invite was sent to.</li>
        </ul>
        {!user?.id ? (
          <Link href={ROUTES.loginWithReturn(`/team/join?token=${encodeURIComponent(token)}`)} className={goldBtn}>
            <span className="relative z-10">Sign in to accept</span>
          </Link>
        ) : (
          <button
            type="button"
            disabled={accepting}
            className={goldBtn}
            onClick={async () => {
              setErr(null)
              try {
                const { account } = await accept(token).unwrap()
                setAccount({ accountId: account.sellerAccountId, role: account.role, name: account.sellerName })
                router.push(`${ROUTES.dashboard}?tab=leads`)
              } catch (e) {
                setErr(
                  getApiErrorCode(e) === "INVITE_NOT_FOR_YOU"
                    ? "This invite was sent to a different mobile number or email. Sign in with that one."
                    : getApiErrorMessage(e) ?? "Couldn't accept the invite.",
                )
              }
            }}
          >
            <span className="relative z-10">{accepting ? "Joining…" : "Accept and open the CRM"}</span>
          </button>
        )}
        {err && <p className="text-xs font-semibold text-red-500">{err}</p>}
      </div>
    )
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <div className="space-y-5 border border-brand-border bg-card p-6">
        <h1 className="flex items-center gap-2 font-serif text-2xl font-bold text-brand-secondary">
          <Users className="h-5 w-5 text-brand-primary-dark" /> Join a team
        </h1>
        {body()}
      </div>
    </main>
  )
}
