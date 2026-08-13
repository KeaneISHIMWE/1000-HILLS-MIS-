"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { FileText, Check, MessageSquareWarning, Paperclip } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea, Field } from "@/components/ui/Input";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { StatItem } from "@/components/patterns/StatCard";
import { ReportStatusBadge, TaskStatusBadge } from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

export function ReportDetail({ reportId }: { reportId: string }) {
  const report = useQuery(api.reports.get, {
    reportId: reportId as Id<"reports">,
  });
  const review = useMutation(api.reports.review);

  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState<"approve" | "changes" | null>(null);

  if (report === undefined) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-72" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (report === null) {
    return (
      <EmptyState
        icon={<FileText />}
        title="Report not found"
        description="It may have been removed, or you may not have access to it."
        action={{ label: "Back to reports", href: "/reports" }}
      />
    );
  }

  async function decide(decision: "approved" | "changes_requested") {
    if (decision === "changes_requested" && !note.trim()) {
      toast.error("Explain what needs changing so the author knows what to do.");
      return;
    }

    setBusy(decision === "approved" ? "approve" : "changes");
    try {
      await review({
        reportId: report!._id,
        decision,
        note: note.trim() || undefined,
      });
      toast.success(
        decision === "approved" ? "Report approved" : "Changes requested",
      );
      setNote("");
    } catch (error) {
      toast.error(messageFrom(error, "Could not submit the review."));
    } finally {
      setBusy(null);
    }
  }

  const sections = [
    { label: "Work performed", value: report.workPerformed },
    { label: "Challenges", value: report.challenges },
    { label: "Achievements", value: report.achievements },
    { label: "Next steps", value: report.nextSteps },
  ].filter((section) => section.value?.trim());

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${report.periodType === "daily" ? "Daily" : "Weekly"} report — ${formatDate(report.reportDate)}`}
        breadcrumb={[{ label: "Reports", href: "/reports" }, { label: "Detail" }]}
        actions={<ReportStatusBadge status={report.status} size="md" />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {report.status === "changes_requested" && report.reviewNote && (
            <Card className="border-bad/25 bg-bad/[0.05]">
              <CardContent className="flex gap-3 py-4">
                <MessageSquareWarning
                  className="mt-0.5 size-4 shrink-0 text-bad"
                  aria-hidden
                />
                <div>
                  <p className="text-body text-fg">Changes requested</p>
                  <p className="mt-1 text-meta leading-relaxed text-fg-muted">
                    {report.reviewNote}
                  </p>
                  <p className="mt-1.5 text-eyebrow text-fg-subtle">
                    {report.reviewerName} ·{" "}
                    {report.reviewedAt ? formatDateTime(report.reviewedAt) : ""}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {report.status === "approved" && (
            <Card className="border-good/25 bg-good/[0.05]">
              <CardContent className="flex gap-3 py-4">
                <Check className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
                <div>
                  <p className="text-body text-fg">Approved</p>
                  {report.reviewNote && (
                    <p className="mt-1 text-meta text-fg-muted">
                      {report.reviewNote}
                    </p>
                  )}
                  <p className="mt-1.5 text-eyebrow text-fg-subtle">
                    {report.reviewerName} ·{" "}
                    {report.reviewedAt ? formatDateTime(report.reviewedAt) : ""}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="space-y-5 pt-5">
              {sections.map((section) => (
                <div key={section.label}>
                  <h3 className="text-eyebrow uppercase text-fg-subtle">
                    {section.label}
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-body leading-relaxed text-fg-muted">
                    {section.value}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {report.tasks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Linked tasks ({report.tasks.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-0">
                {report.tasks.map((task) => (
                  <Link
                    key={task._id}
                    href={`/tasks/${task._id}`}
                    className="flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2 transition-colors hover:bg-white/[0.04]"
                  >
                    <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                      {task.title}
                    </span>
                    <TaskStatusBadge status={task.status} size="sm" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {report.attachments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Attachments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {report.attachments.map((attachment) => (
                  <a
                    key={attachment.storageId}
                    href={attachment.url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-3 py-2.5 transition-colors hover:border-line"
                  >
                    <Paperclip className="size-4 shrink-0 text-fg-subtle" />
                    <span className="min-w-0 flex-1 truncate text-meta text-fg">
                      {attachment.name}
                    </span>
                    <span className="text-eyebrow text-fg-subtle">
                      {formatFileSize(attachment.size)}
                    </span>
                  </a>
                ))}
              </CardContent>
            </Card>
          )}

          {report.canReview && (
            <Card className="border-brand-500/25">
              <CardHeader>
                <CardTitle>Review this report</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <Field
                  label="Note"
                  htmlFor="review-note"
                  hint="Required when requesting changes."
                >
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    placeholder="Feedback for the author…"
                  />
                </Field>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="primary"
                    icon={<Check />}
                    loading={busy === "approve"}
                    disabled={busy !== null}
                    onClick={() => void decide("approved")}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    icon={<MessageSquareWarning />}
                    loading={busy === "changes"}
                    disabled={busy !== null}
                    onClick={() => void decide("changes_requested")}
                  >
                    Request changes
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <StatItem label="Employee" value={report.employeeName} />
                <StatItem label="Department" value={report.departmentName ?? "—"} />
                <StatItem
                  label="Period"
                  value={report.periodType === "daily" ? "Daily" : "Weekly"}
                />
                <StatItem label="Date" value={formatDate(report.reportDate)} />
                <StatItem
                  label="Hours worked"
                  value={report.hoursWorked ? `${report.hoursWorked}h` : "—"}
                />
                <StatItem
                  label="Submitted"
                  value={
                    report.submittedAt
                      ? formatDateTime(report.submittedAt)
                      : "Not yet submitted"
                  }
                />
                {report.reviewerName && (
                  <StatItem label="Reviewed by" value={report.reviewerName} />
                )}
              </dl>
            </CardContent>
          </Card>

          {report.isOwn && report.status !== "approved" && (
            <Button variant="secondary" fullWidth asChild>
              <Link href="/reports/new">Edit or submit a new report</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
