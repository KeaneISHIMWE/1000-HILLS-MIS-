import { fetchAction } from "convex/nextjs";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

type AuthTokens = { token: string; refreshToken: string };

function cookieNames(host: string) {
  const isLocal = /(localhost|127\.0\.0\.1):\d+/.test(host);
  const prefix = isLocal ? "" : "__Host-";
  return {
    token: `${prefix}__convexAuthJWT`,
    refresh: `${prefix}__convexAuthRefreshToken`,
    verifier: `${prefix}__convexAuthOAuthVerifier`,
    secure: !isLocal,
  };
}

function cookieOptions(secure: boolean) {
  return {
    secure,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}

function applyTokens(
  response: NextResponse,
  names: ReturnType<typeof cookieNames>,
  tokens: AuthTokens | null,
) {
  const options = cookieOptions(names.secure);
  if (tokens === null) {
    response.cookies.set(names.token, "", { ...options, maxAge: undefined, expires: new Date(0) });
    response.cookies.set(names.refresh, "", { ...options, maxAge: undefined, expires: new Date(0) });
  } else {
    response.cookies.set(names.token, tokens.token, options);
    response.cookies.set(names.refresh, tokens.refreshToken, options);
  }
  response.cookies.set(names.verifier, "", { ...options, maxAge: undefined, expires: new Date(0) });
}

/**
 * Direct sign-in/sign-out proxy.
 *
 * Convex Auth's Next.js middleware refreshes tokens on every matched request
 * *before* running the action. That extra Convex round-trip is what made
 * "Sign in" sit on the spinner. This route only performs the action itself.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    const originHost = new URL(origin).host;
    if (originHost !== request.headers.get("host")) {
      return new NextResponse("Invalid origin", { status: 403 });
    }
  }

  const body = (await request.json()) as {
    action?: string;
    args?: Record<string, unknown> & {
      refreshToken?: string;
      params?: { code?: string };
    };
  };
  const action = body.action;
  const args = body.args ?? {};

  if (action !== "auth:signIn" && action !== "auth:signOut") {
    return new NextResponse("Invalid action", { status: 400 });
  }

  const names = cookieNames(request.headers.get("host") ?? "");
  const jar = await cookies();

  if (action === "auth:signIn" && args.refreshToken !== undefined) {
    const refreshToken = jar.get(names.refresh)?.value;
    if (!refreshToken) {
      return NextResponse.json({ tokens: null });
    }
    args.refreshToken = refreshToken;
  }

  const token = jar.get(names.token)?.value;
  const skipCallerAuth =
    action === "auth:signIn" &&
    (args.refreshToken !== undefined || args.params?.code !== undefined);

  try {
    const result = (await fetchAction(
      action as never,
      args as never,
      skipCallerAuth ? {} : token ? { token } : {},
    )) as {
      redirect?: string;
      verifier?: string;
      tokens?: AuthTokens | null;
    };

    if (action === "auth:signOut") {
      const response = NextResponse.json(null);
      applyTokens(response, names, null);
      return response;
    }

    if (result.redirect !== undefined) {
      return NextResponse.json({ redirect: result.redirect });
    }

    if (result.tokens !== undefined) {
      const response = NextResponse.json({
        tokens:
          result.tokens !== null
            ? { token: result.tokens.token, refreshToken: "dummy" }
            : null,
      });
      applyTokens(response, names, result.tokens);
      return response;
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("auth action failed:", error);
    const response = NextResponse.json(
      { error: error instanceof Error ? error.message : "Sign-in failed" },
      { status: 400 },
    );
    applyTokens(response, names, null);
    return response;
  }
}
