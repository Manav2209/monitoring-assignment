import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Next 15 defaults dynamic-page client caching to 0, which makes every
    // filter/mode navigation hit the server again. Dashboard data is immutable
    // per dataset, so keep the client router cache warm for a few minutes.
    staleTimes: {
      dynamic: 300,
      static: 180,
    },
  },
};

export default nextConfig;
