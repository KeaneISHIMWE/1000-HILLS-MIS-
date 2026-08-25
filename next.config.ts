import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {},
  // Production Convex URL is already public in the live client bundle.
  // Keep it as a build fallback so a Vercel project without dashboard env
  // vars still talks to the same backend as ims.1000hillsenergy.com.
  env: {
    NEXT_PUBLIC_CONVEX_URL:
      process.env.NEXT_PUBLIC_CONVEX_URL ??
      "https://accurate-dotterel-218.convex.cloud",
    NEXT_PUBLIC_CONVEX_SITE_URL:
      process.env.NEXT_PUBLIC_CONVEX_SITE_URL ??
      "https://accurate-dotterel-218.convex.site",
  },
  // typedRoutes is deliberately off. Navigation is generated from the single
  // config in `src/lib/nav.ts` rather than hand-written hrefs, so it would
  // catch few typos, while every dynamic link (`/tasks/${id}`) and every
  // query-string link (`/support?new=1`) would need a cast to satisfy it.
  typedRoutes: false,
};

export default nextConfig;
