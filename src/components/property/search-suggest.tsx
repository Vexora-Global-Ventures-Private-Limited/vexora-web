"use client"

import { popularCities } from "@/lib/vxp-data"
import { useEffect, useState, type KeyboardEvent, useMemo } from "react"
import { Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { displayTitle, formatLocation, formatPaise, propertyTypeLabel } from "@/lib/api-mappers"
import { useGetActiveLocationsQuery, useSearchQuery } from "@/store/api/searchApi"

/** One dropdown row: a listing, shown as a clean title plus a short detail line. */
export type Suggestion = {
  /** Listing slug — picking a suggestion opens this listing. */
  slug: string
  title: string
  /** "2 BHK · Apartment · Mumbai · ₹ 50 L" */
  meta: string
}

/**
 * Debounced GET /search (limit 5) — the full listing documents, so each row
 * can show BHK, type, place and price, not just a title string like
 * /search/suggest gives. Below 2 characters nothing is requested.
 */
export function useSearchSuggestions(input: string): Suggestion[] {
  const [debounced, setDebounced] = useState(input.trim())
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(input.trim()), 250)
    return () => window.clearTimeout(t)
  }, [input])
  const skip = debounced.length < 2
  const { currentData } = useSearchQuery({ q: debounced, limit: 5 }, { skip })
  return useMemo(
    () =>
      skip
        ? []
        : (currentData?.hits ?? []).map((doc) => ({
            slug: doc.slug,
            title: displayTitle(doc.title),
            meta: [
              doc.bhk ? `${doc.bhk} BHK` : null,
              propertyTypeLabel(doc.property_type),
              formatLocation(doc),
              formatPaise(doc.price),
            ]
              .filter(Boolean)
              .join(" · "),
          })),
    [skip, currentData],
  )
}

/**
 * City names to offer / resolve typed text against: the Location Master
 * (district + city levels — listings store the district name, e.g. "Mumbai")
 * plus the cities the site already promotes. The Location Master is still
 * sparse on dev (Mumbai / Andheri only), and on its own it hid cities that do
 * have live listings — typing "Pune" became a text search that found nothing.
 * The search API matches `city` exactly, so names keep their canonical case.
 */
export function useCityNames(): string[] {
  const { data } = useGetActiveLocationsQuery()
  return useMemo(() => {
    const names = [
      ...(data ?? []).filter((l) => l.type === "district" || l.type === "city").map((l) => l.name),
      ...popularCities.map((c) => c.name),
    ]
    const byKey = new Map<string, string>()
    for (const n of names) if (!byKey.has(n.toLowerCase())) byKey.set(n.toLowerCase(), n)
    return Array.from(byKey.values()).sort()
  }, [data])
}

/** Typed text → search params: an exact (case-insensitive) city match becomes `city`, anything else `q`. */
export function resolveSearchText(text: string, cities: string[]): { city?: string; q?: string } {
  const trimmed = text.trim()
  if (!trimmed) return {}
  const city = cities.find((c) => c.toLowerCase() === trimmed.toLowerCase())
  return city ? { city } : { q: trimmed }
}

/**
 * Keyboard behaviour for a suggestion dropdown: ↑/↓ move the highlight,
 * Enter picks the highlighted suggestion (or submits the typed text when
 * nothing is highlighted), Escape closes the list.
 */
const slugsOf = (list: Suggestion[]) => list.map((s) => s.slug).join("\u0000")

export function useSuggestionKeys({
  suggestions,
  onPick,
  onSubmit,
}: {
  suggestions: Suggestion[]
  onPick: (s: Suggestion) => void
  onSubmit: () => void
}) {
  const [active, setActive] = useState(-1)
  const [dismissed, setDismissed] = useState(false)
  const count = suggestions.length
  // A new suggestion set (the user typed) clears the highlight and reopens the list.
  const [lastSet, setLastSet] = useState(suggestions)
  if (lastSet !== suggestions && slugsOf(lastSet) !== slugsOf(suggestions)) {
    setLastSet(suggestions)
    setActive(-1)
    setDismissed(false)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && count > 0) {
      e.preventDefault()
      setDismissed(false)
      setActive((i) => (i + 1) % count)
    } else if (e.key === "ArrowUp" && count > 0) {
      e.preventDefault()
      setActive((i) => (i <= 0 ? count - 1 : i - 1))
    } else if (e.key === "Escape") {
      setDismissed(true)
      setActive(-1)
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (!dismissed && active >= 0 && active < count) onPick(suggestions[active])
      else onSubmit()
      setDismissed(true)
    }
  }

  return { active: dismissed ? -1 : active, open: !dismissed, onKeyDown }
}

export function SuggestionList({
  id,
  suggestions,
  onPick,
  active = -1,
  className,
}: {
  /** Pair with the input's aria-controls; option ids derive from it. */
  id?: string
  suggestions: Suggestion[]
  onPick: (s: Suggestion) => void
  active?: number
  className?: string
}) {
  if (suggestions.length === 0) return null
  return (
    <ul
      id={id}
      role="listbox"
      aria-label="Search suggestions"
      className={cn(
        "absolute left-0 right-0 top-full z-40 mt-1 border border-brand-border-light bg-card py-1 text-left shadow-xl",
        className,
      )}
    >
      {suggestions.map((s, i) => (
        <li key={s.slug} id={id ? `${id}-${i}` : undefined} role="option" aria-selected={i === active}>
          <button
            type="button"
            tabIndex={-1}
            // onMouseDown so the pick lands before the input's blur hides the list.
            onMouseDown={(e) => {
              e.preventDefault()
              onPick(s)
            }}
            className={cn(
              "flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-brand-secondary hover:bg-brand-surface",
              i === active && "bg-brand-surface",
            )}
          >
            <Search className="h-3 w-3 shrink-0 text-brand-secondary/40" />
            <span className="flex min-w-0 flex-col text-left">
              <span className="truncate">{s.title}</span>
              <span className="truncate text-[11px] font-normal text-brand-secondary/55">{s.meta}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
