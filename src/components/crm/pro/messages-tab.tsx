"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { MessageCircle, Send } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/lib/routes"
import { getApiErrorMessage } from "@/lib/api-error"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useGetChatMessagesQuery, useGetChatThreadsQuery, useMarkChatReadMutation, useSendChatMessageMutation } from "@/store/api/crmApi"
import { timeAgo } from "@/components/crm/crm-lead"
import { Textarea } from "@/components/ui/textarea"
import { ComingSoon } from "@/components/crm/pro/shared"

/**
 * In-app chat between buyer and seller (CRM spec D10 — optional, needs the
 * client's OK). Phone numbers and emails typed into a message are hidden by
 * the server so contact stays inside VXP. Polls every 12 s.
 */
export function MessagesTab() {
  const can = useCrmFeature("chat")
  const params = useSearchParams()
  const router = useRouter()
  const [side, setSide] = useState<"all" | "seller" | "buyer">("all")
  const { data: threads = [], isLoading } = useGetChatThreadsQuery(side === "all" ? {} : { side }, { skip: !can, pollingInterval: 12_000 })
  const selected = params.get("thread") ?? threads[0]?._id ?? null
  if (!can) return <ComingSoon feature="chat" title="Messages" />
  const select = (id: string) => router.replace(`${ROUTES.dashboard}?tab=messages&thread=${id}`)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-brand-secondary">Messages</h2>
          <p className="text-sm text-brand-muted-foreground">Chat with buyers and sellers without sharing your number.</p>
        </div>
        <div className="flex gap-1 text-xs">
          {(["all", "seller", "buyer"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSide(s)} className={cn("border px-3 py-1.5 font-semibold", side === s ? "border-brand-primary bg-brand-primary/10" : "border-brand-border")}>
              {s === "all" ? "All" : s === "seller" ? "My buyers" : "Sellers I contacted"}
            </button>
          ))}
        </div>
      </div>
      <div className="grid min-h-[480px] grid-cols-1 border border-brand-border bg-card md:grid-cols-[280px_1fr]">
        <ul className="max-h-[520px] overflow-y-auto border-b border-brand-border md:border-b-0 md:border-r">
          {isLoading && <li className="p-4 text-xs text-brand-muted-foreground">Loading…</li>}
          {!isLoading && threads.length === 0 && <li className="p-4 text-xs text-brand-muted-foreground">No conversations yet. Start one from a lead or an enquiry.</li>}
          {threads.map((t) => (
            <li key={t._id}>
              <button
                type="button"
                onClick={() => select(t._id)}
                className={cn("block w-full border-b border-brand-border/60 px-4 py-3 text-left hover:bg-brand-tertiary/40", selected === t._id && "bg-brand-tertiary/60")}
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="truncate text-sm">{t.counterpartName}</b>
                  {t.unread > 0 && <span className="rounded-full bg-brand-primary px-1.5 text-[10px] font-bold text-ink-black">{t.unread}</span>}
                </div>
                <div className="truncate text-[11px] text-brand-secondary/55">
                  {t.side === "seller" ? "Buyer · " : "Seller · "}
                  {t.lead.listingTitle ?? t.lead.projectName}
                </div>
                {t.lastMessage && (
                  <div className="mt-0.5 truncate text-[11px] text-brand-secondary/70">
                    {t.lastMessage.mine ? "You: " : ""}
                    {t.lastMessage.text} · {timeAgo(t.lastMessage.at)}
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
        {selected ? <Conversation key={selected} threadId={selected} /> : <div className="grid place-items-center p-8 text-sm text-brand-muted-foreground">Pick a conversation.</div>}
      </div>
    </div>
  )
}

function Conversation({ threadId }: { threadId: string }) {
  const { data: messages = [], isLoading } = useGetChatMessagesQuery(threadId, { pollingInterval: 12_000 })
  const [send, { isLoading: sending }] = useSendChatMessageMutation()
  const [markRead] = useMarkChatReadMutation()
  const [text, setText] = useState("")
  const end = useRef<HTMLDivElement>(null)
  const now = Date.now()
  const visible = messages.filter((m) => new Date(m.createdAt).getTime() <= now + 1000)
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" })
    void markRead(threadId)
  }, [visible.length, threadId, markRead])
  const submit = async () => {
    const t = text.trim()
    if (!t || sending) return
    try {
      await send({ threadId, text: t }).unwrap()
      setText("")
    } catch (err) {
      toast.error(getApiErrorMessage(err) ?? "Couldn't send.")
    }
  }
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto p-4" style={{ maxHeight: 440 }}>
        {isLoading && <p className="text-xs text-brand-muted-foreground">Loading…</p>}
        {visible.map((m) => (
          <div key={m._id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[80%] px-3 py-2 text-sm", m.mine ? "bg-brand-primary/20 text-brand-secondary" : "border border-brand-border bg-brand-tertiary/40")}>
              <div className="whitespace-pre-wrap break-words">{m.text}</div>
              <div className="mt-0.5 text-[10px] text-brand-muted-foreground">{timeAgo(m.createdAt)}</div>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex items-end gap-2 border-t border-brand-border p-3">
        <Textarea
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              void submit()
            }
          }}
          placeholder="Write a message… (numbers and emails are hidden automatically)"
          className="min-h-11 flex-1 resize-none bg-card text-sm"
          aria-label="Message"
        />
        <button type="button" onClick={submit} disabled={sending || !text.trim()} className="btn-gold relative grid h-11 w-11 place-items-center overflow-hidden disabled:opacity-50" aria-label="Send">
          <Send className="relative z-10 h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export { MessageCircle as MessagesIcon }
