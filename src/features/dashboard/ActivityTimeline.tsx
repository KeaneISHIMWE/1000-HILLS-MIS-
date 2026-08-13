"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckSquare,
  CircleCheck,
  FileText,
  Megaphone,
  Users,
  CalendarCheck,
  Activity,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/Feedback";
import type { Tone } from "@convex/lib/domain";
import { toneText } from "@/lib/tone";

const KIND_META: Record<string, { icon: LucideIcon; tone: Tone }> = {
  task_created: { icon: CheckSquare, tone: "idle" },
  task_completed: { icon: CircleCheck, tone: "good" },
  report_submitted: { icon: FileText, tone: "wait" },
  announcement: { icon: Megaphone, tone: "brand" },
  meeting: { icon: Users, tone: "active" },
  request_reviewed: { icon: CalendarCheck, tone: "good" },
};

export function ActivityTimeline({
  entries,
}: {
  entries: {
    id: string;
    kind: string;
    title: string;
    detail?: string;
    at: number;
    href?: string;
    actor: { name: string; avatarUrl: string | null } | null;
  }[];
}) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<Activity />}
        title="Nothing has happened yet today"
        description="Tasks, reports, meetings and announcements from today will appear here as they happen."
        size="sm"
      />
    );
  }

  return (
    <ol className="relative space-y-1">
      {/* Single rail behind the icons rather than a border per row. */}
      <span
        className="absolute left-[0.9375rem] top-2 bottom-2 w-px bg-line-subtle"
        aria-hidden
      />

      {entries.map((entry) => {
        const meta = KIND_META[entry.kind] ?? { icon: Activity, tone: "idle" as Tone };
        const Icon = meta.icon;

        const content = (
          <div
            className={cn(
              "relative flex items-start gap-3 rounded-[var(--radius-sm)] px-2 py-2",
              entry.href && "transition-colors hover:bg-white/[0.04]",
            )}
          >
            <span
              className={cn(
                "relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                "border border-line-subtle bg-surface",
                toneText[meta.tone],
              )}
              aria-hidden
            >
              <Icon className="size-3" />
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-meta text-fg">{entry.title}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {entry.detail && (
                  <span className="text-eyebrow text-fg-subtle">{entry.detail}</span>
                )}
                {entry.actor && (
                  <>
                    <span className="text-eyebrow text-fg-subtle" aria-hidden>
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar
                        name={entry.actor.name}
                        src={entry.actor.avatarUrl}
                        size="xs"
                      />
                      <span className="text-eyebrow text-fg-subtle">
                        {entry.actor.name}
                      </span>
                    </span>
                  </>
                )}
              </div>
            </div>

            <time
              className="shrink-0 text-eyebrow tabular text-fg-subtle"
              dateTime={new Date(entry.at).toISOString()}
            >
              {formatTime(entry.at)}
            </time>
          </div>
        );

        return (
          <li key={entry.id}>
            {entry.href ? <Link href={entry.href}>{content}</Link> : content}
          </li>
        );
      })}
    </ol>
  );
}
