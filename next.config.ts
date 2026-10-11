import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AVIF first, WebP for browsers without it (the login image).
  images: { formats: ["image/avif", "image/webp"] },
};

export default nextConfig;
