import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";

/**
 * Next.js 16 renamed `middleware` to `proxy` (Node runtime, not edge).
 *
 * This is a UX convenience only: it keeps signed-out visitors off application
 * routes so nobody sees an empty shell flash before redirecting. Signed-in
 * staff who open /login are sent on by the login form, not by this proxy.
 * It is NOT the security boundary — every Convex query and mutation
 * independently re-derives the caller and checks capabilities, so a forged
 * cookie here still reaches no data.
 */
const isPublicRoute = createRouteMatcher(["/login", "/forgot-password"]);

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
  const authenticated = await convexAuth.isAuthenticated();

  // Only bounce signed-out visitors off application routes.
  // Do NOT also send signed-in visitors from /login → /dashboard here.
  // `isAuthenticated()` in this proxy and `isAuthenticatedNextjs()` in a
  // server layout can disagree (stale cookie, token refresh, suspended
  // employee). Those two redirects in opposite directions become an infinite
  // loop, which Chrome surfaces as "This page couldn't load".
  if (!isPublicRoute(request) && !authenticated) {
    return nextjsMiddlewareRedirect(request, "/login");
  }
});

export const config = {
  // Everything except Next internals and static files.
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
