import type { NextConfig } from "next";

// Images live on the API host (…/public/…). IMAGE_UNOPTIMIZED=1 serves them as-is (escape hatch if the host blocks the optimizer).
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_BASE_URL ?? "");
  } catch {
    return null;
  }
})();

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Deliberately no script-src: Next's inline scripts would need nonces.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Admin image uploads are posted through a Server Action.
    serverActions: { bodySizeLimit: "10mb" },
    // Client router reuses visited dynamic pages for 30s; server actions that call revalidatePath clear it.
    staleTimes: { dynamic: 30 },
  },
  images: {
    unoptimized: process.env.IMAGE_UNOPTIMIZED === "1",
    remotePatterns: apiOrigin
      ? [
          {
            protocol: apiOrigin.protocol.replace(":", "") as "http" | "https",
            hostname: apiOrigin.hostname,
            port: apiOrigin.port,
            pathname: "/public/**",
          },
        ]
      : [],
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    minimumCacheTTL: 60 * 60 * 24,
    // Local backends (localhost / private IPs) are blocked by the optimizer unless allowed — dev only.
    ...(process.env.NODE_ENV !== "production" ? { dangerouslyAllowLocalIP: true } : {}),
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
