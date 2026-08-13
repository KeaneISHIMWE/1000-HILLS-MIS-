"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { differenceInCalendarDays, format } from "date-fns";
import { api } from "@convex/_generated/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  LEAVE_TYPES,
  LEAVE_TYPE_META,
  WORK_LOCATIONS,
  WORK_LOCATION_LABELS,
  type LeaveType,
  type WorkLocation,
} from "@convex/lib/domain";

/**
 * One dialog for both request kinds — they share dates, a reason and the same
 * validation, and splitting them would duplicate all of that to change two
 * fields.
 */
export function LeaveRequestDialog({
  mode,
  onOpenChange,
}: {
  mode: "leave" | "remote" | null;
  onOpenChange: (open: boolean) => void;
}) {
  const requestLeave = useMutation(api.leave.requestLeave);
  const requestRemote = useMutation(api.leave.requestRemote);

  const today = format(new Date(), "yyyy-MM-dd");
  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(today);
  const [reason, setReason] = React.useState("");
  const [leaveType, setLeaveType] = React.useState<LeaveType>("annual");
  const [workLocation, setWorkLocation] = React.useState<WorkLocation>("home");
  const [locationDetail, setLocationDetail] = React.useState("");
  const [startTime, setStartTime] = React.useState("08:00");
  const [endTime, setEndTime] = React.useState("17:00");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setStartDate(today);
      setEndDate(today);
      setReason("");
      setError(null);
    }
    onOpenChange(next);
  }

  // The end date is clamped by derivation rather than corrected afterwards by
  // an effect, so it can never render a range that runs backwards.
  const effectiveEnd = endDate < startDate ? startDate : endDate;

  const spanDays =
    differenceInCalendarDays(new Date(effectiveEnd), new Date(startDate)) + 1;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Please give a reason for the request.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (mode === "leave") {
        await requestLeave({
          leaveType,
          startDate,
          endDate: effectiveEnd,
          reason,
        });
      } else {
        await requestRemote({
          startDate,
          endDate: effectiveEnd,
          reason,
          workLocation,
          locationDetail: locationDetail.trim() || undefined,
          expectedStartTime: startTime,
          expectedEndTime: endTime,
        });
      }
      toast.success("Request submitted for approval");
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not submit the request."));
    } finally {
      setSubmitting(false);
    }
  }

  const isLeave = mode === "leave";

  return (
    <Dialog open={mode !== null} onOpenChange={handleOpenChange}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {isLeave ? "Request leave" : "Request remote work"}
            </DialogTitle>
            <DialogDescription>
              {isLeave
                ? "Your manager and HR will be notified for approval."
                : "Approved remote days are recorded on your attendance automatically."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2 text-meta text-fg"
              >
                {error}
              </p>
            )}

            {isLeave ? (
              <Field label="Leave type" htmlFor="leave-type" required>
                <SimpleSelect<LeaveType>
                  value={leaveType}
                  onValueChange={setLeaveType}
                  aria-label="Leave type"
                  options={LEAVE_TYPES.map((type) => ({
                    value: type,
                    label: `${LEAVE_TYPE_META[type].label}${
                      LEAVE_TYPE_META[type].entitlement > 0
                        ? ` (${LEAVE_TYPE_META[type].entitlement} days/year)`
                        : ""
                    }`,
                  }))}
                />
              </Field>
            ) : (
              <>
                <Field label="Work location" htmlFor="remote-location" required>
                  <SimpleSelect<WorkLocation>
                    value={workLocation}
                    onValueChange={setWorkLocation}
                    aria-label="Work location"
                    options={WORK_LOCATIONS.map((location) => ({
                      value: location,
                      label: WORK_LOCATION_LABELS[location],
                    }))}
                  />
                </Field>
                {workLocation !== "home" && (
                  <Field label="Location detail" htmlFor="remote-detail">
                    <Input
                      value={locationDetail}
                      onChange={(e) => setLocationDetail(e.target.value)}
                      placeholder="e.g. Kigali Heights site office"
                    />
                  </Field>
                )}
              </>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date" htmlFor="request-start" required>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="End date" htmlFor="request-end" required>
                <Input
                  type="date"
                  value={effectiveEnd}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </Field>
            </div>

            {spanDays > 0 && (
              <p className="text-meta text-fg-subtle">
                {spanDays} calendar day{spanDays === 1 ? "" : "s"} selected —
                weekends are excluded from the working-day total.
              </p>
            )}

            {!isLeave && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Expected start" htmlFor="remote-from">
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </Field>
                <Field label="Expected end" htmlFor="remote-to">
                  <Input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </Field>
              </div>
            )}

            <Field label="Reason" htmlFor="request-reason" required>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder={
                  isLeave
                    ? "Why do you need this time off?"
                    : "Why do you need to work remotely?"
                }
                required
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Submit request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
