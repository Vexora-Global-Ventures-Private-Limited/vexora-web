/**
 * Hosts next/image may optimise — keep in sync with `images.remotePatterns`
 * in next.config.ts. Listing photos can be a pasted link from any https host
 * (e.g. a Google Images thumbnail); next/image throws on an unlisted host, so
 * those render unoptimised instead. Not "allow every host" in the config: that
 * would turn our image optimiser into an open proxy.
 */
const OPTIMIZED_HOSTS = new Set(["images.unsplash.com", "res.cloudinary.com"])

/** True when next/image can optimise `src` (a local path or an allowed host). */
export function canOptimizeImage(src: string | undefined | null): boolean {
  if (!src) return true
  if (src.startsWith("/")) return true
  try {
    const url = new URL(src)
    return url.protocol === "https:" && OPTIMIZED_HOSTS.has(url.hostname)
  } catch {
    return false
  }
}
