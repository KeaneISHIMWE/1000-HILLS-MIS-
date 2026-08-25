import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Signed-out visitors are sent to /login by the client shell after auth
  // hydrates. Convex functions remain the security boundary.
  return <AppShell>{children}</AppShell>;
}
