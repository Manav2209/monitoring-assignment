import type { MetadataRoute } from "next";

/**
 * Dashboards are unguessable UUID links and the checks API is read-only;
 * keep both out of crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/d/", "/api/"],
      },
    ],
  };
}
