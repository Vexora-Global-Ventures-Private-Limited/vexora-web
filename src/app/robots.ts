import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/server-api"

/** Public pages are crawlable; signed-in areas are not. Replaces public/robots.txt. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/listings/",
        "/projects/new",
        "/projects/*/edit",
        "/promote",
        "/advertiser",
        "/reports",
        "/login",
        "/signup",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
