"use client"

import Link from "next/link"
import { useSyncExternalStore } from "react"
import { ROUTES } from "@/lib/routes"

const KEY = "vxp-cookie-notice"
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "dismissed"
  } catch {
    return true // storage blocked — don't nag on every page
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

function dismiss() {
  try {
    window.localStorage.setItem(KEY, "dismissed")
  } catch {
    // Storage blocked — the notice just shows again next visit.
  }
  listeners.forEach((n) => n())
}

/**
 * One-time notice. VXP only uses essential storage today (keeping you signed
 * in, your preferences) — no analytics or ad cookies — so there's nothing to
 * opt out of. If optional tracking is ever added, this must become a real
 * accept / reject choice before that tracking runs.
 */
/** True once the notice is dismissed (and during SSR). Floating buttons use
 *  it to stay out of the notice's way while it shows (BUG-005). */
export function useCookieNoticeDismissed(): boolean {
  // Server snapshot "true" = hidden during SSR, so there's no hydration flash.
  return useSyncExternalStore(subscribe, read, () => true)
}

export function CookieNotice() {
  const dismissed = useCookieNoticeDismissed()
  if (dismissed) return null
  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 border border-brand-border bg-card p-4 text-xs text-brand-secondary/80 shadow-2xl sm:flex-row sm:items-center"
    >
      <p className="flex-1 leading-relaxed">
        VXP uses only essential cookies and browser storage to keep you signed in and remember your preferences.{" "}
        <Link href={ROUTES.privacy} className="font-semibold text-brand-primary-dark underline">Privacy Policy</Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        className="btn-gold relative shrink-0 overflow-hidden px-4 py-2 text-xs font-bold"
      >
        <span className="relative z-10">Got it</span>
      </button>
    </div>
  )
}
