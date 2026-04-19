import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/prototype", destination: "/prototype/index.html" },
      { source: "/prototype/", destination: "/prototype/index.html" },
    ];
  },
};

export default nextConfig;
