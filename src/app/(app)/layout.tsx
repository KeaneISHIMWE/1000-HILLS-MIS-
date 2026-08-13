import { redirect } from "next/navigation";
import { isAuthenticatedNextjs } from "@convex-dev/auth/nextjs/server";
import { AppShell } from "@/components/shell/AppShell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // A second gate behind proxy.ts, for direct requests that bypass it.
  // Neither is the security boundary: Convex functions check capabilities on
  // every call, so an unauthenticated request reaches an empty shell at worst.
  if (!(await isAuthenticatedNextjs())) {
    redirect("/login");
  }

  return <AppShell>{children}</AppShell>;
}
