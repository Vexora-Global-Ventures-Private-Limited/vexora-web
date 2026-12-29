"use client"

import { useState } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Clock, Inbox, Trophy, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { useGetCrmAnalyticsQuery } from "@/store/api/crmApi"
import { CHANNEL_LABEL } from "@/components/crm/crm-lead"
import { StatCard } from "@/components/dashboard/stat-card"
import { panelClass } from "@/components/crm/pro/shared"

const RANGES = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
]
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** Funnel, response time, sources and trend (CRM spec D9). */
export function AdvancedAnalytics() {
  const [days, setDays] = useState("30")
  const to = new Date()
  const from = new Date(Date.now() - (Number(days) - 1) * 86_400_000)
  const { data, isLoading, isError, refetch } = useGetCrmAnalyticsQuery({ from: ymd(from), to: ymd(to) })
  if (isLoading) return <p className="text-sm text-brand-muted-foreground">Loading analytics…</p>
  if (isError || !data)
    return (
      <p className="text-sm text-red-500">
        Couldn&apos;t load analytics. <button onClick={() => refetch()} className="underline">Retry</button>
      </p>
    )
  const maxFunnel = Math.max(1, ...data.funnel.map((f) => f.count))
  const maxChannel = Math.max(1, ...data.byChannel.map((c) => c.count))
  const rt = data.responseTime
  return (
    <div className="space-y-5">
      <div className="flex gap-1">
        {RANGES.map((r) => (
          <button key={r.id} type="button" onClick={() => setDays(r.id)} className={cn("border px-3 py-1.5 text-xs font-semibold", days === r.id ? "border-brand-primary bg-brand-primary/10" : "border-brand-border")}>
            Last {r.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Leads" value={data.totals.leads} icon={Inbox} />
        <StatCard label="Won" value={data.totals.won} icon={Trophy} hint={data.totals.leads ? `${Math.round((data.totals.won / data.totals.leads) * 100)}% win rate` : undefined} />
        <StatCard label="Lost" value={data.totals.lost} icon={XCircle} />
        <StatCard
          label="Median first response"
          value={rt.medianMinutes == null ? 0 : rt.medianMinutes < 60 ? rt.medianMinutes : Math.round((rt.medianMinutes / 60) * 10) / 10}
          suffix={rt.medianMinutes == null || rt.medianMinutes < 60 ? " min" : " h"}
          decimals={rt.medianMinutes != null && rt.medianMinutes >= 60 ? 1 : 0}
          icon={Clock}
          hint={`${rt.within1hPct}% within 1 hour`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={panelClass}>
          <h3 className="mb-3 text-sm font-bold">Funnel — leads that reached each stage</h3>
          <div className="space-y-2">
            {data.funnel.map((f) => (
              <div key={f.key}>
                <div className="flex justify-between text-xs">
                  <span>{f.label}</span>
                  <span className="text-brand-muted-foreground">
                    {f.count} · {f.pctOfTotal}%
                  </span>
                </div>
                <div className="mt-1 h-2 bg-brand-tertiary">
                  <div className="h-2 bg-brand-primary" style={{ width: `${(f.count / maxFunnel) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className={panelClass}>
          <h3 className="mb-3 text-sm font-bold">How buyers reach you</h3>
          <div className="space-y-2">
            {data.byChannel.map((c) => (
              <div key={c.channel}>
                <div className="flex justify-between text-xs">
                  <span>{CHANNEL_LABEL[c.channel]}</span>
                  <span className="text-brand-muted-foreground">{c.count}</span>
                </div>
                <div className="mt-1 h-2 bg-brand-tertiary">
                  <div className="h-2 bg-teal-500" style={{ width: `${(c.count / maxChannel) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          {rt.noResponseCount > 0 && <p className="mt-3 text-xs text-amber-700">{rt.noResponseCount} delivered leads haven&apos;t been contacted yet.</p>}
        </div>
      </div>

      <div className={panelClass}>
        <h3 className="mb-3 text-sm font-bold">New leads per day</h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.series}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
              <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={10} />
              <YAxis allowDecimals={false} fontSize={10} width={28} />
              <Tooltip />
              <Bar dataKey="count" name="Leads" fill="#c9a227" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={panelClass}>
          <h3 className="mb-3 text-sm font-bold">Top sources</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-brand-muted-foreground">
                <th className="pb-1 font-semibold">Listing / project</th>
                <th className="pb-1 text-right font-semibold">Leads</th>
                <th className="pb-1 text-right font-semibold">Won</th>
              </tr>
            </thead>
            <tbody>
              {[...data.bySource.listings.map((l) => ({ id: l._id, name: l.title, count: l.count, won: l.won })), ...data.bySource.projects.map((p) => ({ id: p._id, name: `${p.name} (project)`, count: p.count, won: p.won }))]
                .sort((a, b) => b.count - a.count)
                .slice(0, 8)
                .map((s) => (
                  <tr key={s.id} className="border-t border-brand-border/60">
                    <td className="py-1.5">{s.name}</td>
                    <td className="py-1.5 text-right">{s.count}</td>
                    <td className="py-1.5 text-right">{s.won}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {data.bySource.ads.length > 0 && <p className="mt-2 text-[11px] text-brand-muted-foreground">From your ads: {data.bySource.ads.reduce((n, a) => n + a.count, 0)} leads</p>}
        </div>
        <div className={panelClass}>
          <h3 className="mb-3 text-sm font-bold">Average time in each stage</h3>
          <div className="space-y-1.5 text-xs">
            {data.timeInStage.map((t) => (
              <div key={t.key} className="flex justify-between border-b border-brand-border/50 pb-1">
                <span>{t.label}</span>
                <span className="text-brand-muted-foreground">{t.avgHours < 48 ? `${t.avgHours} h` : `${(t.avgHours / 24).toFixed(1)} days`}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
