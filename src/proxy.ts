import { convexAuthNextjsMiddleware } from "@convex-dev/auth/nextjs/server";

/**
 * Convex Auth cookie refresh and /api/auth proxying.
 *
 * This must NOT run on application pages. `handleAuthenticationInRequest`
 * talks to Convex on every matched request; when that call is slow or the
 * visitor has a stale session cookie, the document never arrives and Chrome
 * shows "This page couldn't load". Sign-in still goes through /api/auth.
 * Keeping people on the right side of login is done in the client shell.
 */
const authProxy = convexAuthNextjsMiddleware();

export default authProxy;
export { authProxy as proxy };

export const config = {
  matcher: ["/api/auth", "/api/auth/:path*"],
};
