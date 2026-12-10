import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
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
