import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  allowedDevOrigins: ["**.e2b.app"],
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
