import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <>
      <div className="mb-7">
        <h1 className="text-title text-fg">Sign in</h1>
        <p className="mt-1.5 text-body text-fg-muted">
          Use your 1000 Hills work account to continue.
        </p>
      </div>
      <LoginForm />
    </>
  );
}
