import type { NextConfig } from "next";

/**
 * Product photos are served by the KodeOne host, which is kept out of the repository:
 * the allowed image host is read from KODEONE_BASE_URL at build time. Without it, photos
 * are shown unoptimised (see src/lib/storefront/images.ts).
 */
function photoHosts(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const base = process.env.KODEONE_BASE_URL;
  if (!base) return [];
  const url = new URL(base);
  return [
    {
      protocol: url.protocol.replace(":", "") as "http" | "https",
      hostname: url.hostname,
      pathname: "/storage/**",
    },
  ];
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: photoHosts(),
    // Photo URLs carry a unique file name, so a stored copy never goes stale.
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
