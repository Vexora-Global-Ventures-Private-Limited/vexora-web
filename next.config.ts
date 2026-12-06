import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Vercel handles Next.js output natively — standalone is for self-hosting only */
  allowedDevOrigins: ["192.168.1.246"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      // Photos uploaded through lib/cloudinary.ts.
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
  // Baseline security headers. No framing (stops clickjacking on one-click
  // actions); no full Content-Security-Policy yet — it needs browser testing
  // against Next.js inline scripts first.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]
  },
  // Local-dev proxy. The API's CORS list only allows the deployed site, not
  // localhost. With API_PROXY_TARGET set and NEXT_PUBLIC_API_BASE_URL left
  // empty, the browser calls this app's own /api/v1/* and Next forwards it
  // server-side — no CORS involved. Unset in production (Vercel), where the
  // site calls the API directly.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/+$/, "")
    // /receipts/* too: receipt pdfUrls are relative to the API host.
    return target
      ? [
          { source: "/api/v1/:path*", destination: `${target}/api/v1/:path*` },
          { source: "/receipts/:path*", destination: `${target}/receipts/:path*` },
        ]
      : []
  },
  reactStrictMode: false,
};

export default nextConfig;
