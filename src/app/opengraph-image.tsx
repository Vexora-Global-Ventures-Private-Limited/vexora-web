import { ImageResponse } from "next/og"

/**
 * Default share image (og:image / twitter:image) for every page that doesn't
 * set its own — e.g. a listing with no photos (5 Dec test, W5). Brand colours
 * from globals.css; no external fonts or images, so it can't fail to load.
 */
export const alt = "VXP — India's Elite Real Estate Marketplace"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: "#121110",
          color: "#f4ede0",
        }}
      >
        <div style={{ fontSize: 132, fontWeight: 800, letterSpacing: 8, color: "#c4a23a" }}>VXP</div>
        <div style={{ marginTop: 24, fontSize: 52, fontWeight: 600 }}>India&apos;s Elite Real Estate Marketplace</div>
        <div style={{ marginTop: 20, fontSize: 30, opacity: 0.7 }}>Verified listings · Sponsored placements · Lead management</div>
      </div>
    ),
    size,
  )
}
