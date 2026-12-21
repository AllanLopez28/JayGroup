import type { NextConfig } from "next";

// Static media in public/ never changes under the same name: a new version of an image or
// video gets a new file name (scripts/optimize-images.mjs and optimize-videos.mjs write
// size-suffixed names). That lets browsers keep them for a year without revalidating.
// /_next/static is already served as immutable by Next itself (content-hashed names).
const IMMUTABLE = "public, max-age=31536000, immutable";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    // 85 for photos that fill large cropped tiles (the collage); 75 stays the default
    qualities: [75, 85],
  },
  async headers() {
    return [
      { source: "/images/:path*", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
      { source: "/videos/:path*", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
    ];
  },
};

export default nextConfig;
