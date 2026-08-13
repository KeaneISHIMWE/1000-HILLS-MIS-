"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { Mail, CheckCircle2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";

/**
 * There is no outbound email service in this system, so rather than showing a
 * "check your inbox" screen for a message that will never arrive, the request
 * is routed to the people who can actually act on it: HR and administrators
 * receive it in their notification tray and reset the password from Admin.
 *
 * The response is identical whether or not the address belongs to staff —
 * a different message would let an outsider enumerate the company directory.
 */
export function ForgotPasswordForm() {
  const requestReset = useMutation(api.auth_requests.requestPasswordReset);
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [email, setEmail] = React.useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await requestReset({ email: email.trim().toLowerCase() });
    } finally {
      // Succeed visibly either way — a failure here would itself be a signal.
      setSubmitting(false);
      setSubmitted(true);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-good/25 bg-good/[0.06] px-4 py-3.5">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
          <div>
            <p className="text-body text-fg">Request submitted</p>
            <p className="mt-1 text-meta leading-relaxed text-fg-muted">
              If <span className="text-fg">{email}</span> belongs to a 1000 Hills
              account, your administrator has been notified and will issue a new
              password. For anything urgent, contact HR directly.
            </p>
          </div>
        </div>

        <Button variant="secondary" fullWidth asChild>
          <Link href="/login">Return to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field label="Work email" htmlFor="reset-email" required>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@1000hillsenergy.com"
          required
          icon={<Mail />}
          disabled={submitting}
        />
      </Field>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
      >
        Request password reset
      </Button>
    </form>
  );
}
