"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import {
  Users,
  Plus,
  MapPin,
  FileText,
  ListChecks,
  AlertCircle,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { formatDateTime, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { AvatarStack } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { MeetingStatusBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { MeetingFormDialog } from "./MeetingFormDialog";
import { useNow } from "@/hooks/useNow";

export function MeetingsView() {
  const router = useRouter();
  const params = useSearchParams();

  const tab = params.get("tab") ?? "upcoming";
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");
  const now = useNow();

  const upcoming = useQuery(api.meetings.list, { upcoming: true, status: "scheduled" });
  const past = useQuery(api.meetings.list, { status: "completed" });
  const myActionItems = useQuery(api.meetings.myActionItems);

  function setTab(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "upcoming") next.delete("tab");
    else next.set("tab", value);
    next.delete("new");
    router.replace(`/meetings?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meetings"
        description="Agendas, minutes and the action items that come out of them."
        actions={
          <PermissionGate capability="meeting.write">
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              Schedule meeting
            </Button>
          </PermissionGate>
        }
      />

      {myActionItems && myActionItems.length > 0 && (
        <Card className="border-brand-500/25 bg-brand-500/[0.04]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ListChecks className="size-4 text-brand-400" />
              Your action items ({myActionItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="space-y-1.5">
              {myActionItems.slice(0, 5).map((item) => {
                const overdue = item.dueDate && item.dueDate < now;
                return (
                  <li
                    key={item._id}
                    className="flex items-start gap-3 rounded-[var(--radius-sm)] px-2 py-1.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-meta text-fg">
                        {item.description}
                      </span>
                      <span className="mt-0.5 block text-eyebrow text-fg-subtle">
                        From {item.meetingTitle}
                        {item.dueDate && (
                          <span className={cn(overdue && "text-bad")}>
                            {" · due "}
                            {formatDate(item.dueDate)}
                          </span>
                        )}
                      </span>
                    </span>
                    <Badge tone={item.status === "in_progress" ? "active" : "idle"} size="sm">
                      {item.status === "in_progress" ? "In progress" : "Open"}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="past">Minutes</TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="pt-4">
          <MeetingList
            meetings={upcoming}
            emptyTitle="No upcoming meetings"
            emptyDescription="Scheduled meetings you are invited to will appear here."
            onOpen={(id) => router.push(`/meetings/${id}`)}
          />
        </TabsContent>

        <TabsContent value="past" className="pt-4">
          <MeetingList
            meetings={past}
            emptyTitle="No past meetings"
            emptyDescription="Once a meeting is completed and its minutes are recorded, it appears here."
            onOpen={(id) => router.push(`/meetings/${id}`)}
            showMinutesState
          />
        </TabsContent>
      </Tabs>

      <MeetingFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

function MeetingList({
  meetings,
  emptyTitle,
  emptyDescription,
  onOpen,
  showMinutesState = false,
}: {
  meetings:
    | {
        _id: string;
        title: string;
        startAt: number;
        endAt: number;
        location?: string;
        status: "scheduled" | "completed" | "cancelled";
        organizer: { name: string; avatarUrl: string | null } | null;
        participants: { name: string; avatarUrl: string | null }[];
        openActionItems: number;
        hasMinutes: boolean;
        wasAbsent: boolean;
      }[]
    | undefined;
  emptyTitle: string;
  emptyDescription: string;
  onOpen: (id: string) => void;
  showMinutesState?: boolean;
}) {
  if (meetings === undefined) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    );
  }

  if (meetings.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Users />} title={emptyTitle} description={emptyDescription} />
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {meetings.map((meeting) => (
        <Card key={meeting._id} interactive>
          <button
            type="button"
            onClick={() => onOpen(meeting._id)}
            className="w-full text-left"
          >
            <CardContent className="pt-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-card text-fg">{meeting.title}</h3>
                    <MeetingStatusBadge status={meeting.status} />
                    {/* The whole point of minutes: someone who missed it can
                        catch up, and the system says so plainly. */}
                    {meeting.wasAbsent && (
                      <span className="inline-flex items-center gap-1 text-eyebrow uppercase text-brand-400">
                        <AlertCircle className="size-3" />
                        You missed this
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-subtle">
                    <span>{formatDateTime(meeting.startAt)}</span>
                    {meeting.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" />
                        {meeting.location}
                      </span>
                    )}
                    {meeting.organizer && (
                      <span>Organised by {meeting.organizer.name}</span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-3">
                    <AvatarStack people={meeting.participants} max={5} size="xs" />
                    {showMinutesState && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 text-eyebrow",
                          meeting.hasMinutes ? "text-good" : "text-fg-subtle",
                        )}
                      >
                        <FileText className="size-3" />
                        {meeting.hasMinutes ? "Minutes recorded" : "No minutes yet"}
                      </span>
                    )}
                    {meeting.openActionItems > 0 && (
                      <span className="inline-flex items-center gap-1 text-eyebrow text-brand-400">
                        <ListChecks className="size-3" />
                        {meeting.openActionItems} open action item
                        {meeting.openActionItems === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </button>
        </Card>
      ))}
    </div>
  );
}
