import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:10210";

const config: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default config;
