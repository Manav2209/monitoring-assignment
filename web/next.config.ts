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

/**
 * Moderate CSP: Next needs inline bootstrap scripts and inline styles, so
 * `unsafe-inline` stays for scripts/styles in production. The upload Lambda is
 * the only cross-origin connect target. Development additionally allows eval
 * for Fast Refresh.
 */
const isDevelopment = process.env.NODE_ENV !== "production";
const scriptSrc = isDevelopment
  ? "'self' 'unsafe-inline' 'unsafe-eval'"
  : "'self' 'unsafe-inline'";
const uploadUrl = process.env.NEXT_PUBLIC_UPLOAD_URL;
const connectSrc = ["'self'", ...(uploadUrl ? [uploadUrl] : [])].join(" ");

const contentSecurityPolicy = [
  `default-src 'self'`,
  `script-src ${scriptSrc}`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data:`,
  `font-src 'self' data:`,
  `connect-src ${connectSrc}`,
  `base-uri 'none'`,
  `object-src 'none'`,
  `frame-ancestors 'none'`,
].join("; ");

const headers = [
  ...securityHeaders,
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers }];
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
