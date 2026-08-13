import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";

/**
 * Next.js 16 renamed `middleware` to `proxy` (Node runtime, not edge).
 *
 * This is a UX convenience only: it keeps signed-out visitors off application
 * routes and signed-in staff off the login page, so nobody sees an empty shell
 * flash before redirecting. It is NOT the security boundary — every Convex
 * query and mutation independently re-derives the caller and checks
 * capabilities, so a forged cookie here still reaches no data.
 */
const isSignInRoute = createRouteMatcher(["/login", "/forgot-password"]);
const isPublicRoute = createRouteMatcher(["/login", "/forgot-password"]);

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
  const authenticated = await convexAuth.isAuthenticated();

  if (isSignInRoute(request) && authenticated) {
    return nextjsMiddlewareRedirect(request, "/dashboard");
  }

  if (!isPublicRoute(request) && !authenticated) {
    return nextjsMiddlewareRedirect(request, "/login");
  }
});

export const config = {
  // Everything except Next internals and static files.
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
