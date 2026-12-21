import type { NextConfig } from "next";

const apiInternalUrl = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@briefline/contracts"],
  async rewrites() {
    // Proxy browser `/api/v1/*` requests to Express so session cookies stay same-origin.
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiInternalUrl.replace(/\/$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
