"use client";

import * as React from "react";
import Link from "next/link";
import { useAuthActions } from "@convex-dev/auth/react";
import { ConvexError } from "convex/values";
import { Eye, EyeOff, Mail, Lock, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { ToggleField } from "@/components/ui/Toggle";

export function LoginForm() {
  const { signIn } = useAuthActions();

  const [showPassword, setShowPassword] = React.useState(false);
  const [remember, setRemember] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    formData.set("flow", "signIn");

    try {
      await signIn("password", formData);
      // Hard navigation so the new auth cookies are sent on the first
      // dashboard request. `router.push` can leave the shell waiting on
      // a stale unauthenticated state and look like sign-in is still running.
      window.location.assign("/dashboard");
    } catch (caught) {
      // Wrong password and "no employee for this email" are shown the same
      // way on purpose — confirming which addresses belong to staff would
      // leak the directory. Server/config failures get a different line so
      // they are not mistaken for a bad password.
      const convexMessage =
        caught instanceof ConvexError &&
        typeof (caught.data as { message?: string })?.message === "string"
          ? (caught.data as { message: string }).message
          : null;
      const raw = caught instanceof Error ? caught.message : "";
      // Convex Auth hides InvalidSecret (wrong password) as a generic
      // "Server Error". Treat that as a bad password. Only surface a
      // configuration failure when the backend names the missing keys.
      const isServerFault =
        /JWT_PRIVATE_KEY|JWKS|Missing environment|AuthProviderDiscoveryFailed|auth config/i.test(
          raw,
        );

      setError(
        convexMessage ??
          (isServerFault
            ? "Sign-in is unavailable right now. The authentication service is not fully configured."
            : "Incorrect email or password. Please try again."),
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2.5"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-bad" aria-hidden />
          <p className="text-meta text-fg">{error}</p>
        </div>
      )}

      <Field label="Work email" htmlFor="email" required>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@1000hillsenergy.com"
          required
          icon={<Mail />}
          disabled={submitting}
        />
      </Field>

      <Field label="Password" htmlFor="password" required>
        <Input
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="••••••••"
          required
          icon={<Lock />}
          disabled={submitting}
          suffix={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="pointer-events-auto text-fg-subtle transition-colors hover:text-fg-muted"
              aria-label={showPassword ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          }
        />
      </Field>

      <div className="flex items-center justify-between pt-1">
        <ToggleField
          id="remember"
          label="Keep me signed in"
          control="checkbox"
          checked={remember}
          onCheckedChange={setRemember}
        />
        <Link
          href="/forgot-password"
          className="text-meta text-brand-500 transition-colors hover:text-brand-400"
        >
          Forgot password?
        </Link>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
        className="mt-2"
      >
        Sign in
      </Button>

      <p className="pt-2 text-center text-meta text-fg-subtle">
        Accounts are provisioned by HR. Contact your administrator if you need
        access.
      </p>
    </form>
  );
}
