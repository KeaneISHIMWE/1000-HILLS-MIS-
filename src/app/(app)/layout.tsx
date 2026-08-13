import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth for UX is handled in `src/proxy.ts` (signed-out → /login) and on the
  // client after sign-in. A second server redirect here used to oppose the
  // proxy's /login → /dashboard bounce and crash Chrome with too many redirects.
  // Convex functions remain the security boundary.
  return <AppShell>{children}</AppShell>;
}
