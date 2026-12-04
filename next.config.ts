import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: { proxyClientMaxBodySize: "105mb", serverActions: { bodySizeLimit: "105mb" } },
  outputFileTracingIncludes: {
    "/resident-portal/dashboard/**/*": ["./src/lib/renewals/assets/*.pdf"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
