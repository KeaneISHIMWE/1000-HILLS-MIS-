import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {},
  // typedRoutes is deliberately off. Navigation is generated from the single
  // config in `src/lib/nav.ts` rather than hand-written hrefs, so it would
  // catch few typos, while every dynamic link (`/tasks/${id}`) and every
  // query-string link (`/support?new=1`) would need a cast to satisfy it.
  typedRoutes: false,
};

export default nextConfig;
