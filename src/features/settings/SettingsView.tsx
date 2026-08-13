"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  Monitor,
  ShieldCheck,
  Bell,
  Palette,
  LogOut,
  KeyRound,
  Info,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { formatDateTime, formatAgo } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { ToggleField } from "@/components/ui/Toggle";
import { Skeleton, Separator } from "@/components/ui/Feedback";
import { StatItem } from "@/components/patterns/StatCard";
import { ROLE_LABELS, ROLE_CAPABILITIES, type Role } from "@convex/lib/permissions";
import { Badge } from "@/components/ui/Badge";

const NOTIFICATION_PREFS = [
  { id: "tasks", label: "Task assignments and due dates", defaultOn: true },
  { id: "reports", label: "Report reviews and reminders", defaultOn: true },
  { id: "approvals", label: "Leave and remote work decisions", defaultOn: true },
  { id: "announcements", label: "Company announcements", defaultOn: true },
  { id: "meetings", label: "Meeting invitations and reminders", defaultOn: true },
  { id: "support", label: "Support ticket replies", defaultOn: true },
];

export function SettingsView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab") ?? "account";

  const { signOut } = useAuthActions();
  const employee = useQuery(api.employees.current);
  const sessions = useQuery(api.admin.mySessions);

  // Notification preferences are stored locally: the delivery channel is the
  // in-app tray, and muting a category is a personal display choice rather than
  // something other people's mutations should have to consult.
  const [prefs, setPrefs] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(NOTIFICATION_PREFS.map((p) => [p.id, p.defaultOn])),
  );
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const [compact, setCompact] = React.useState(false);

  React.useEffect(() => {
    // Same as the sidebar: localStorage does not exist during SSR, so stored
    // preferences can only be loaded once mounted.
    const stored = window.localStorage.getItem("1000hills-ims:prefs");
    if (!stored) return;
    try {
      const parsed = JSON.parse(stored) as Record<string, boolean>;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPrefs((current) => ({ ...current, ...parsed }));
    } catch {
      // Corrupt value — fall back to defaults rather than breaking Settings.
    }
  }, []);

  function updatePref(id: string, value: boolean) {
    setPrefs((current) => {
      const next = { ...current, [id]: value };
      window.localStorage.setItem("1000hills-ims:prefs", JSON.stringify(next));
      return next;
    });
  }

  function setTab(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "account") next.delete("tab");
    else next.set("tab", value);
    router.replace(`/settings?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Your account, security, notifications and appearance."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
        </TabsList>

        <TabsContent value="account" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {employee === undefined ? (
                <Skeleton className="h-40" />
              ) : employee === null ? null : (
                <dl className="grid gap-5 sm:grid-cols-2">
                  <StatItem label="Full name" value={employee.name} />
                  <StatItem label="Work email" value={employee.email} />
                  <StatItem
                    label="Employee code"
                    value={<span className="font-mono">{employee.employeeCode}</span>}
                  />
                  <StatItem label="Job title" value={employee.jobTitle} />
                  <StatItem
                    label="Department"
                    value={employee.departmentName ?? "—"}
                  />
                  <StatItem
                    label="Role"
                    value={ROLE_LABELS[employee.role as Role]}
                  />
                </dl>
              )}

              <p className="mt-5 flex items-start gap-2 border-t border-line-subtle pt-4 text-meta leading-relaxed text-fg-subtle">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Your name, role and department are managed by HR. To change them,
                raise an HR enquiry from the support section.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Your access</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {employee ? (
                <>
                  <p className="text-meta text-fg-muted">
                    You are signed in as{" "}
                    <span className="text-fg">
                      {ROLE_LABELS[employee.role as Role]}
                    </span>
                    . That role grants the following permissions.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {ROLE_CAPABILITIES[employee.role as Role].map((capability) => (
                      <Badge key={capability} tone="idle" size="sm">
                        <span className="font-mono">{capability}</span>
                      </Badge>
                    ))}
                  </div>
                  {employee.extraCapabilities &&
                    employee.extraCapabilities.length > 0 && (
                      <>
                        <p className="mt-4 text-meta text-fg-muted">
                          Additional permissions granted to you individually:
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {employee.extraCapabilities.map((capability) => (
                            <Badge key={capability} tone="brand" size="sm">
                              <span className="font-mono">{capability}</span>
                            </Badge>
                          ))}
                        </div>
                      </>
                    )}
                </>
              ) : (
                <Skeleton className="h-24" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4 text-fg-subtle" />
                Password
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-meta leading-relaxed text-fg-muted">
                Password changes are handled by an administrator. Request a reset
                from the sign-in page, or raise an enquiry with IT — the request
                goes to HR and administrators, who issue a new password.
              </p>
              <Button variant="secondary" size="sm" className="mt-3" asChild>
                <Link href="/support?new=1">Request a password reset</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="border-bad/20">
            <CardHeader>
              <CardTitle>Sign out</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-meta text-fg-muted">
                End this session on this device.
              </p>
              <Button
                variant="danger"
                size="sm"
                icon={<LogOut />}
                className="mt-3"
                onClick={async () => {
                  await signOut();
                  router.push("/login");
                }}
              >
                Sign out
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="pt-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="size-4 text-fg-subtle" />
                  Notification preferences
                </CardTitle>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  Choose what appears in your notification tray.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              {NOTIFICATION_PREFS.map((pref) => (
                <ToggleField
                  key={pref.id}
                  id={`pref-${pref.id}`}
                  label={pref.label}
                  checked={prefs[pref.id] ?? true}
                  onCheckedChange={(value) => updatePref(pref.id, value)}
                />
              ))}
              <p className="border-t border-line-subtle pt-4 text-meta leading-relaxed text-fg-subtle">
                These preferences are stored on this device. Notifications about
                approvals you are responsible for are always delivered.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="size-4 text-fg-subtle" />
                Appearance
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              <div className="rounded-[var(--radius-md)] border border-line-subtle bg-inset p-4">
                <div className="flex items-center gap-3">
                  <span className="size-8 rounded-[var(--radius-sm)] border border-brand-500/25 bg-gradient-to-br from-brand-500/20 to-brand-700/5" />
                  <div>
                    <p className="text-body text-fg">1000 Hills dark</p>
                    <p className="text-meta text-fg-subtle">
                      The only theme. Built for long sessions on screen.
                    </p>
                  </div>
                </div>
              </div>

              <Separator />

              <ToggleField
                id="reduced-motion"
                label="Reduce motion"
                description="Minimise transitions and animation. Your system setting is honoured automatically."
                checked={reducedMotion}
                onCheckedChange={setReducedMotion}
              />
              <ToggleField
                id="compact-density"
                label="Compact density"
                description="Tighter table rows, for fitting more on screen."
                checked={compact}
                onCheckedChange={setCompact}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sessions" className="pt-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Monitor className="size-4 text-fg-subtle" />
                  Active sessions
                </CardTitle>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  Where your account is currently signed in.
                </p>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {sessions === undefined ? (
                <Skeleton className="h-24" />
              ) : sessions.length === 0 ? (
                <p className="py-4 text-center text-meta text-fg-subtle">
                  No active sessions found.
                </p>
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {sessions.map((session, index) => (
                    <li
                      key={session._id}
                      className="flex flex-wrap items-center gap-3 py-3"
                    >
                      <ShieldCheck className="size-4 shrink-0 text-good" />
                      <div className="min-w-0 flex-1">
                        <p className="text-meta text-fg">
                          Session {index + 1}
                          {index === 0 && (
                            <span className="ml-2 text-eyebrow text-good">
                              This device
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-eyebrow text-fg-subtle">
                          Started {formatAgo(session.creationTime)} · expires{" "}
                          {formatDateTime(session.expirationTime)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
