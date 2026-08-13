import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Reset password",
};

export default function ForgotPasswordPage() {
  return (
    <>
      <Link
        href="/login"
        className="mb-6 inline-flex items-center gap-1.5 text-meta text-fg-subtle transition-colors hover:text-fg-muted"
      >
        <ArrowLeft className="size-3.5" />
        Back to sign in
      </Link>

      <div className="mb-7">
        <h1 className="text-title text-fg">Reset your password</h1>
        <p className="mt-1.5 text-body text-fg-muted">
          Enter your work email and we will notify your administrator to issue a
          new password.
        </p>
      </div>

      <ForgotPasswordForm />
    </>
  );
}
