import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { inboundWebhook } from "./mail";

const http = httpRouter();

// Mounts /api/auth/* — sign-in, sign-out, token refresh.
auth.addHttpRoutes(http);

/**
 * Dime Mail delivers replies to the company domain here, which is what closes
 * the loop: mail the system sends goes out through Dime Mail, and the answers
 * come back onto the same thread instead of into an inbox nobody watches.
 */
http.route({
  path: "/dime-mail/inbound",
  method: "POST",
  handler: inboundWebhook,
});

export default http;
