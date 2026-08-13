"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { LogIn, LogOut } from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { LiveDot } from "@/components/ui/Feedback";
import { AttendanceStatusBadge } from "@/components/patterns/StatusBadge";
import type { AttendanceStatus } from "@convex/lib/domain";

/**
 * Check-in / check-out, with a clock that ticks while you are on the clock.
 *
 * The elapsed time is derived locally from `checkInAt` on a one-second interval
 * rather than re-querying — the server already told us when the shift started,
 * so a subscription per second would be network traffic for arithmetic.
 */
export function CheckInWidget({
  checkedIn,
  checkedOut,
  record,
}: {
  checkedIn: boolean;
  checkedOut: boolean;
  record: {
    status: string;
    checkInAt: number | null;
    checkOutAt: number | null;
    workedMinutes: number | null;
  } | null;
}) {
  const checkIn = useMutation(api.attendance.checkIn);
  const checkOut = useMutation(api.attendance.checkOut);
  const [busy, setBusy] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);

  const onTheClock = checkedIn && !checkedOut && record?.checkInAt;

  React.useEffect(() => {
    if (!onTheClock || !record?.checkInAt) return;
    const tick = () =>
      setElapsed(Math.floor((Date.now() - record.checkInAt!) / 60000));
    tick();
    const interval = setInterval(tick, 30_000);
    return () => clearInterval(interval);
  }, [onTheClock, record?.checkInAt]);

  async function handleCheckIn() {
    setBusy(true);
    try {
      const result = await checkIn({});
      toast.success(
        result.status === "late"
          ? "Checked in — recorded as late"
          : result.status === "remote"
            ? "Checked in — working remotely today"
            : "Checked in",
      );
    } catch (error) {
      toast.error(messageFrom(error, "Could not check in."));
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckOut() {
    setBusy(true);
    try {
      await checkOut({});
      toast.success("Checked out. Have a good evening.");
    } catch (error) {
      toast.error(messageFrom(error, "Could not check out."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "lit-edge flex shrink-0 items-center gap-4 rounded-[var(--radius-lg)]",
        "border border-line-subtle bg-surface px-4 py-3 shadow-[var(--elev-1)]",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {onTheClock ? (
            <LiveDot label="On the clock" />
          ) : (
            <span className="text-eyebrow uppercase text-fg-subtle">
              {checkedOut ? "Day complete" : "Not checked in"}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-section tabular text-fg">
            {onTheClock
              ? formatDuration(elapsed)
              : checkedOut && record?.workedMinutes
                ? formatDuration(record.workedMinutes)
                : "—"}
          </span>
          {record && (
            <AttendanceStatusBadge
              status={record.status as AttendanceStatus}
              size="sm"
            />
          )}
        </div>
      </div>

      {!checkedIn ? (
        <Button
          variant="primary"
          onClick={() => void handleCheckIn()}
          loading={busy}
          icon={<LogIn />}
        >
          Check in
        </Button>
      ) : !checkedOut ? (
        <Button
          variant="secondary"
          onClick={() => void handleCheckOut()}
          loading={busy}
          icon={<LogOut />}
        >
          Check out
        </Button>
      ) : null}
    </div>
  );
}

/** Convex throws ConvexError with a `{ message }` payload from our guards. */
export function messageFrom(error: unknown, fallback: string): string {
  const data = (error as { data?: unknown })?.data;
  if (data && typeof data === "object" && "message" in data) {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}
