"use client"

import { motion, useReducedMotion } from "framer-motion"
import { Headset, LayoutDashboard } from "lucide-react"
import { useRouter } from "next/navigation"
import { ROUTES } from "@/lib/routes"
import { useNav } from "@/lib/nav-store"
import { EASE_OUT, MOTION } from "@/lib/motion-tokens"
import { useCookieNoticeDismissed } from "@/components/site/cookie-notice"

export function ConciergeFab() {
  const router = useRouter()
  const reduce = useReducedMotion()
  const user = useNav((s) => s.user)
  // Sits in the same bottom-right corner as the cookie notice's "Got it" —
  // stay hidden until the notice is dismissed.
  const cookieNoticeDismissed = useCookieNoticeDismissed()
  if (!cookieNoticeDismissed) return null

  return (
    <motion.button
      type="button"
      // Labelled for what it actually does — there's no advisor service
      // behind it yet (that's a product decision), it opens sign-in.
      aria-label={user ? "Open dashboard" : "Sign in"}
      title={user ? "Open dashboard" : "Sign in"}
      onClick={() => router.push(user ? ROUTES.dashboard : ROUTES.login)}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.5, duration: MOTION.slow, ease: EASE_OUT }}
      className="concierge-fab group fixed bottom-6 right-6 z-[55] grid h-14 w-14 place-items-center rounded-full sm:bottom-8 sm:right-8 sm:h-[3.75rem] sm:w-[3.75rem]"
    >
      <span className="concierge-fab-ring" aria-hidden />
      {user ? (
        <LayoutDashboard className="relative z-10 h-5 w-5 text-brand-secondary" strokeWidth={2.25} />
      ) : (
        <Headset className="relative z-10 h-5 w-5 text-brand-secondary" strokeWidth={2.25} />
      )}
    </motion.button>
  )
}
