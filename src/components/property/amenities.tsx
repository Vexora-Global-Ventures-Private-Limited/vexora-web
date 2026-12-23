"use client"

import {
  ArrowUpDown,
  Baby,
  BookOpen,
  Building2,
  Car,
  CarFront,
  Cctv,
  Check,
  CloudRain,
  Compass,
  ConciergeBell,
  Droplets,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Gamepad2,
  MoveVertical,
  Phone,
  Recycle,
  Satellite,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  Users,
  Waves,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { Amenity } from "@/store/api/searchApi"

/**
 * Icon per amenity `icon` key, as seeded on the backend (GET /amenities,
 * 14 Dec 2026). An admin can add amenities with new keys at any time, so
 * unknown keys fall back to a plain check mark rather than breaking.
 */
const ICONS: Record<string, LucideIcon> = {
  lift: ArrowUpDown,
  parking: Car,
  power_backup: Zap,
  visitor_parking: CarFront,
  playground: Baby,
  clubhouse: Building2,
  community: Users,
  garden: Trees,
  gym: Dumbbell,
  indoor_games: Gamepad2,
  jogging: Footprints,
  library: BookOpen,
  pool: Waves,
  yoga: Flower2,
  cctv: Cctv,
  fire_safety: Flame,
  security: ShieldCheck,
  concierge: ConciergeBell,
  housekeeping: Sparkles,
  maintenance: Wrench,
  ceiling: MoveVertical,
  vastu: Compass,
  rainwater: CloudRain,
  sewage: Recycle,
  solar: Sun,
  dth: Satellite,
  intercom: Phone,
  gas: Flame,
  waste: Trash2,
  water_storage: Droplets,
}

export function amenityIcon(key: string | undefined): LucideIcon {
  return (key && ICONS[key]) || Check
}

/** "sustainability" → "Sustainability"; a missing category groups under "Other". */
function categoryLabel(category: string | undefined) {
  const c = category?.trim()
  return c ? c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, " ") : "Other"
}

/** Groups in the order they first appear (the API already sorts by category, then name). */
export function groupAmenities(amenities: Amenity[]): { category: string; items: Amenity[] }[] {
  const groups = new Map<string, Amenity[]>()
  for (const a of amenities) {
    const label = categoryLabel(a.category)
    groups.set(label, [...(groups.get(label) ?? []), a])
  }
  return Array.from(groups, ([category, items]) => ({ category, items }))
}

/** Read-only list for the property page. Renders nothing when empty. */
export function AmenityList({ amenities, className }: { amenities: Amenity[]; className?: string }) {
  if (amenities.length === 0) return null
  return (
    <div className={cn("space-y-5", className)}>
      {groupAmenities(amenities).map((g) => (
        <div key={g.category}>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-brand-secondary/55">{g.category}</h3>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.items.map((a) => {
              const Icon = amenityIcon(a.icon)
              return (
                <li
                  key={a._id}
                  className="flex items-center gap-2.5 border border-brand-border-light bg-card px-3 py-2.5 text-sm text-brand-secondary"
                >
                  <Icon className="h-4 w-4 shrink-0 text-brand-primary-dark" aria-hidden />
                  <span className="min-w-0 truncate">{a.name}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Tick-box picker for the listing wizard, grouped by category. */
export function AmenityPicker({
  amenities,
  selected,
  onChange,
  disabled,
}: {
  amenities: Amenity[]
  selected: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])

  return (
    <div className="space-y-5">
      {groupAmenities(amenities).map((g) => (
        <fieldset key={g.category}>
          <legend className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">{g.category}</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
            {g.items.map((a) => {
              const Icon = amenityIcon(a.icon)
              const checked = selected.includes(a._id)
              return (
                <label
                  key={a._id}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 border px-3 py-2.5 text-sm transition-colors",
                    checked
                      ? "border-brand-primary bg-brand-primary/10 text-brand-secondary"
                      : "border-brand-border bg-card text-brand-secondary/80 hover:border-brand-primary/60",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-brand-primary"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(a._id)}
                  />
                  <Icon className="h-4 w-4 shrink-0 text-brand-primary-dark" aria-hidden />
                  <span className="min-w-0 truncate">{a.name}</span>
                </label>
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
