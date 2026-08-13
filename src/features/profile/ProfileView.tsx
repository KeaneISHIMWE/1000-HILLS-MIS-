"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { Save, Mail, Phone, MapPin, Briefcase, Building2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Feedback";
import { StatItem } from "@/components/patterns/StatCard";
import { ProgressRing } from "@/components/ui/Progress";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { ROLE_LABELS, ROLE_DESCRIPTIONS, type Role } from "@convex/lib/permissions";
import { EMPLOYMENT_TYPE_LABELS, type EmploymentType } from "@convex/lib/domain";

export function ProfileView() {
  const employee = useQuery(api.employees.current);
  const dashboard = useQuery(api.dashboard.overview);

  if (employee === undefined) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (employee === null) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Your profile"
        description="How you appear to colleagues across the system."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center">
              <Avatar
                name={employee.name}
                src={employee.avatarUrl}
                size="xl"
                ring
              />
              <h2 className="mt-4 text-section text-fg">{employee.name}</h2>
              <p className="mt-0.5 text-meta text-fg-muted">{employee.jobTitle}</p>
              <Badge tone="brand" size="md" className="mt-3">
                {ROLE_LABELS[employee.role as Role]}
              </Badge>
              <p className="mt-3 text-eyebrow leading-relaxed text-fg-subtle">
                {ROLE_DESCRIPTIONS[employee.role as Role]}
              </p>
            </div>

            <dl className="mt-6 space-y-4 border-t border-line-subtle pt-5">
              <StatItem
                label="Employee code"
                value={<span className="font-mono">{employee.employeeCode}</span>}
              />
              <StatItem
                label="Email"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="size-3.5 text-fg-subtle" />
                    <span className="truncate">{employee.email}</span>
                  </span>
                }
              />
              <StatItem
                label="Department"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-3.5 text-fg-subtle" />
                    {employee.departmentName ?? "—"}
                  </span>
                }
              />
              <StatItem
                label="Employment"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="size-3.5 text-fg-subtle" />
                    {
                      EMPLOYMENT_TYPE_LABELS[
                        employee.employmentType as EmploymentType
                      ]
                    }
                  </span>
                }
              />
              <StatItem label="Joined" value={formatDate(employee.hireDate)} />
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Edit your details</CardTitle>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  Name, role and department are managed by HR.
                </p>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {/* Keyed on the record so the fields initialise from the query
                  through a remount, rather than an effect copying the values
                  into state every time the live query re-emits. */}
              <ProfileForm
                key={employee._id}
                initial={{
                  phone: employee.phone ?? "",
                  location: employee.location ?? "",
                  bio: employee.bio ?? "",
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your activity</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {dashboard === undefined ? (
                <Skeleton className="h-28" />
              ) : (
                <div className="grid gap-5 sm:grid-cols-4">
                  <div className="flex flex-col items-center">
                    <ProgressRing
                      value={
                        dashboard.tasks.total > 0
                          ? (dashboard.tasks.completed / dashboard.tasks.total) * 100
                          : 0
                      }
                      size={64}
                      strokeWidth={5}
                      tone="good"
                      label="Task completion"
                    />
                    <span className="mt-2 text-eyebrow uppercase text-fg-subtle">
                      Tasks done
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <ProgressRing
                      value={dashboard.goals.averageProgress}
                      size={64}
                      strokeWidth={5}
                      tone="brand"
                      label="Goal progress"
                    />
                    <span className="mt-2 text-eyebrow uppercase text-fg-subtle">
                      Goals
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-[1.75rem] font-semibold tabular text-fg">
                      {dashboard.reports.approved}
                    </span>
                    <span className="mt-1 text-eyebrow uppercase text-fg-subtle">
                      Reports approved
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-[1.75rem] font-semibold tabular text-fg">
                      {dashboard.tasks.completedThisWeek}
                    </span>
                    <span className="mt-1 text-eyebrow uppercase text-fg-subtle">
                      Done this week
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * The editable half of the profile.
 *
 * Split out and remounted by key so its initial values come from props at mount
 * time. That keeps a live query update from overwriting text the user is part
 * way through typing — the bug an effect-based sync would introduce.
 */
function ProfileForm({
  initial,
}: {
  initial: { phone: string; location: string; bio: string };
}) {
  const updateProfile = useMutation(api.employees.updateMyProfile);

  const [phone, setPhone] = React.useState(initial.phone);
  const [location, setLocation] = React.useState(initial.location);
  const [bio, setBio] = React.useState(initial.bio);
  const [saving, setSaving] = React.useState(false);

  const dirty =
    phone !== initial.phone ||
    location !== initial.location ||
    bio !== initial.bio;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ phone, location, bio });
      toast.success("Profile updated");
    } catch (error) {
      toast.error(messageFrom(error, "Could not save your profile."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" htmlFor="profile-phone">
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+250…"
            icon={<Phone />}
          />
        </Field>
        <Field label="Location" htmlFor="profile-location">
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Kigali, Rwanda"
            icon={<MapPin />}
          />
        </Field>
      </div>

      <Field
        label="About"
        htmlFor="profile-bio"
        hint="A short note colleagues see when they look you up."
      >
        <Textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={4}
          placeholder="What you work on, and what people can come to you for…"
        />
      </Field>

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          icon={<Save />}
          loading={saving}
          disabled={!dirty}
        >
          Save changes
        </Button>
      </div>
    </form>
  );
}
